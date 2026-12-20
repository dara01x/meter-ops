import { useCallback, useEffect, useMemo, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { makeXlsx, saveFile, type Cell } from "@/lib/xlsx";
import { activeTeams, listBatches, listStock, personNames, stockTeams, STOCK_STATUSES, type StockBatch, type StockMeter, type StockStatus, type StockTeam } from "@/data/stock";
import { ScanDialog } from "@/pages/field/ScanDialog";
import { Toast } from "@/pages/users/Toast";
import { attention, fill, meterTeam, NO_STOCK_FILTERS, stockCounts, stockShown, westDigits, type StockFilters } from "./stockModel";
import { StockChip } from "./stockBits";
import { StockPanel } from "./StockPanel";
import { MoveDialog } from "./MoveDialog";
import { TeamsView } from "./TeamsView";
import { MovesView } from "./MovesView";

const PAGE = 200;
type View = "meters" | "teams" | "moves";

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)"), f = () => setWide(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return wide;
};

// The Stock page (phase 27): every smart meter by its number, from the warehouse to a team to installed (read from
// the installation records), returned or damaged. The admin and the planner record movements; manager, office and
// control room read.
export function StockPage() {
  const { t } = useLanguage();
  const me = usePerson();
  const canAct = me.role === "admin" || me.role === "planner";
  const wide = useWide();
  const [rows, setRows] = useState<StockMeter[] | null>(null);
  const [batches, setBatches] = useState<StockBatch[]>([]);
  const [teamRows, setTeamRows] = useState<StockTeam[]>([]);
  const [teams, setTeams] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [view, setView] = useSavedState<View>("stock-view", "meters");
  const [f, setF] = useSavedState<StockFilters>("stock", NO_STOCK_FILTERS);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [finding, setFinding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, b, tm, at] = await Promise.all([listStock(), listBatches(), stockTeams(), canAct ? activeTeams().catch(() => []) : Promise.resolve([])]);
      setRows(r); setBatches(b); setTeamRows(tm); setTeams(at); setFailed(false);
      const ids = [...new Set(b.flatMap((x) => [x.by_user, x.undone_by]).filter((x): x is string => !!x))];
      if (ids.length) setNames(await personNames(ids).catch(() => ({})));
    } catch { setFailed(true); }
  }, [canAct]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible" && !moving) void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load, moving]);

  const counts = useMemo(() => stockCounts(rows ?? [], batches), [rows, batches]);
  const shown = useMemo(() => stockShown(rows ?? [], f), [rows, f]);
  const att = useMemo(() => attention(rows ?? []), [rows]);
  const teamList = useMemo(() => [...new Set((rows ?? []).map(meterTeam).filter((x): x is string => !!x))].sort(), [rows]);
  const openRow = rows?.find((r) => r.serial === open) ?? null;
  const narrow = !!openRow && wide && view === "meters";
  const up = <K extends keyof StockFilters>(k: K, v: StockFilters[K]) => { setF((x) => ({ ...x, [k]: v })); setLimit(PAGE); };
  const card = (only: Partial<StockFilters>) => { setView("meters"); setF({ ...NO_STOCK_FILTERS, q: f.q, ...only }); setLimit(PAGE); };
  const cardOn = (only: Partial<StockFilters>) => view === "meters" && (Object.keys(NO_STOCK_FILTERS) as (keyof StockFilters)[])
    .every((k) => k === "q" || ({ ...NO_STOCK_FILTERS, ...only })[k] === f[k]);

  const found = (raw: string) => {
    setFinding(false);
    const s = westDigits(raw).replace(/\D/g, "") || raw.trim();
    setView("meters"); setF({ ...NO_STOCK_FILTERS, q: s }); setLimit(PAGE);
    if (rows?.some((r) => r.serial === s)) setOpen(s); else setToast(fill(t("skFindNone"), { s }));
  };

  const exportXl = () => {
    const day = fmtDateTime(new Date().toISOString()).slice(0, 10).replace(/\//g, "-");
    if (view === "teams") {
      const head: Cell[] = [t("skTmTeam"), t("skTmIssued"), t("skTmInstalled"), t("skTmWith"), t("skTmReturned"), t("skTmDamaged")];
      const body: Cell[][] = teamRows.map((x) => [x.team, x.issued, x.installed, x.with_now, x.returned, x.damaged]);
      const att2: Cell[][] = att.map((a) => [a.serial, a.kind, a.team, a.other, a.task, a.days || null]);
      return saveFile(makeXlsx([{ name: t("skViewTeams"), rows: [head, ...body] }, { name: t("skAttT"), rows: [[t("skColMeter"), "kind", t("skColTeam"), "other team", t("skColInst"), "days"], ...att2] }]), `stock-teams-${day}.xlsx`);
    }
    if (view === "moves") {
      const head: Cell[] = [t("skMvCode"), t("skMvKind"), t("skMvTeam"), t("skMvCount"), t("skMvNote"), t("skMvBy"), t("skMvAt"), t("skUndone")];
      const body: Cell[][] = batches.map((b) => [b.code, t(`skK_${b.kind}`), b.team, b.meter_count, b.note, names[b.by_user ?? ""] ?? "", fmtDateTime(b.at), b.undone_at ? `${fmtDateTime(b.undone_at)} · ${b.undo_reason}` : ""]);
      return saveFile(makeXlsx([{ name: t("skViewMoves"), rows: [head, ...body] }]), `stock-movements-${day}.xlsx`);
    }
    const head: Cell[] = [t("skColMeter"), t("skColStatus"), t("skColTeam"), t("skColInst"), t("skHCust").replace(" {c}", ""), t("skPIssued"), t("skColLast"), t("skMvAt"), t("skMvNote")];
    const body: Cell[][] = shown.map((r) => [r.serial, t(`skSt_${r.status}`) + (r.in_stock ? "" : ` (${t("skNoRecord")})`), meterTeam(r), r.task_id, r.customer_name,
      r.issued_team ? `${r.issued_team} · ${fmtDateTime(r.issued_at!).slice(0, 10)}` : "", r.last_code, r.last_at ? fmtDateTime(r.last_at) : "", r.last_note]);
    saveFile(makeXlsx([{ name: t("skViewMeters"), rows: [head, ...body] }]), `stock-meters-${day}.xlsx`);
  };

  const cards: [string, number, (() => void) | null, boolean, string][] = [
    [t("skCWarehouse"), counts.warehouse, () => card({ status: "warehouse" }), cardOn({ status: "warehouse" }), "text-ok"],
    [t("skCTeams"), counts.team, () => card({ status: "team" }), cardOn({ status: "team" }), "text-[#1d5a9c]"],
    [t("skCInstalled"), counts.installed, () => card({ status: "installed" }), cardOn({ status: "installed" }), "text-ink"],
    [t("skCDamaged"), counts.damaged, () => card({ status: "damaged" }), cardOn({ status: "damaged" }), "text-bad"],
    [t("skCReturned"), counts.returned, () => setView("moves"), false, "text-[#8a5f13]"],
    [t("skCNoRecord"), counts.noRecord, () => card({ noRecord: true }), cardOn({ noRecord: true }), "text-warn"],
  ];
  const select = "h-10 rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";
  const inst = (r: StockMeter) => r.task_id ? <><b className="block truncate font-semibold"><bdi>{r.task_id}</bdi></b>{r.customer_name && <small className="block truncate text-[11.5px] text-muted"><bdi>{r.customer_name}</bdi></small>}</> : <span className="text-muted">—</span>;
  const last = (r: StockMeter) => r.last_code
    ? <><bdi>{r.last_code}</bdi> · <bdi>{fmtDateTime(r.last_at!).slice(0, 5)}</bdi>{r.last_note && <small className="block truncate text-[11.5px] text-muted"><bdi dir="auto">{r.last_note}</bdi></small>}</>
    : r.installed_at ? <>{t("skSt_installed")} · <bdi>{fmtDateTime(r.installed_at).slice(0, 5)}</bdi></> : "—";
  const status = (r: StockMeter) => <><StockChip s={r.status} />{!r.in_stock && <small className="mt-0.5 block text-[11px] font-semibold text-warn">{t("skNoRecord")}</small>}</>;

  const head = (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex gap-0.5 rounded-ctl bg-paper-3 p-[3px]" role="group">
          {(["meters", "teams", "moves"] as View[]).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={`rounded-[9px] px-3 py-1.5 text-[13px] font-semibold ${view === v ? "bg-paper text-navy shadow-card" : "text-muted"}`}>
              {t(({ meters: "skViewMeters", teams: "skViewTeams", moves: "skViewMoves" } as Record<View, StringKey>)[v])}
            </button>
          ))}
        </span>
        <span className="flex-1" />
        <button type="button" onClick={exportXl} className="inline-flex h-10 items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 text-[13px] font-semibold text-navy"><Icon name="download" className="h-4 w-4" />{t("skExport")}</button>
        {canAct && <button type="button" onClick={() => setMoving(true)} className="inline-flex h-10 items-center gap-1.5 rounded-ctl bg-navy px-4 text-[13px] font-semibold text-white"><Icon name="plus" className="h-4 w-4" />{t("skNew")}</button>}
      </div>
      <div className={`mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 ${narrow ? "2xl:grid-cols-6" : "xl:grid-cols-6"}`}>
        {cards.map(([label, n, go, on, c]) => (
          <button key={label} type="button" onClick={go ?? undefined} aria-pressed={on}
            className={`rounded-tile border bg-paper px-3 py-2.5 text-start shadow-card ${on ? "border-navy ring-1 ring-navy" : "border-line"}`}>
            <b className={`block text-[22px] tabular-nums leading-tight ${c}`}>{n.toLocaleString("en")}</b>
            <span className="block text-[12px] text-muted">{label}</span>
          </button>
        ))}
      </div>
    </>
  );

  const meters = (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={f.status} onChange={(e) => up("status", e.target.value as StockStatus | "")} aria-label={t("skAllSt")} className={select}>
          <option value="">{t("skAllSt")}</option>{STOCK_STATUSES.map((s) => <option key={s} value={s}>{t(`skSt_${s}`)}</option>)}
        </select>
        <select value={f.team} onChange={(e) => up("team", e.target.value)} aria-label={t("skAllTeams")} className={select}>
          <option value="">{t("skAllTeams")}</option>{teamList.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper px-3">
          <Icon name="search" className="h-4 w-4 text-muted" />
          <input value={f.q} onChange={(e) => up("q", e.target.value)} placeholder={t("skSearch")} aria-label={t("skSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
          <button type="button" onClick={() => setFinding(true)} title={t("skFind")} aria-label={t("skFind")} className="grid h-7 w-7 place-items-center rounded-md text-navy hover:bg-paper-3"><Icon name="scan" className="h-[18px] w-[18px]" /></button>
        </label>
      </div>
      {!shown.length ? <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{rows?.length ? t("skEmpty") : t("skNone")}</p> : (
        <>
          <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
            <table className="w-full border-collapse text-[13px]">
              <thead><tr className="bg-paper-2 text-xs text-muted">
                {(["skColMeter", "skColStatus", "skColTeam", "skColInst", ...(narrow ? [] : ["skColLast"])] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}
              </tr></thead>
              <tbody>
                {shown.slice(0, limit).map((r) => (
                  <tr key={r.serial} onClick={() => setOpen(r.serial)} aria-selected={r.serial === open}
                    className={`cursor-pointer border-t border-line ${r.serial === open ? "bg-gold-50 shadow-[inset_3px_0_0_#d49836] rtl:shadow-[inset_-3px_0_0_#d49836]" : "hover:bg-paper-2"}`}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold" dir="ltr">{r.serial}</td>
                    <td className="px-3 py-2.5">{status(r)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5"><bdi>{meterTeam(r) ?? "—"}</bdi></td>
                    <td className="max-w-[220px] px-3 py-2.5">{inst(r)}</td>
                    {!narrow && <td className="max-w-[220px] px-3 py-2.5 text-[12.5px]">{last(r)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 md:hidden">
            {shown.slice(0, limit).map((r) => (
              <button key={r.serial} type="button" onClick={() => setOpen(r.serial)} className="rounded-tile border border-line bg-paper p-3 text-start shadow-card">
                <span className="flex items-center justify-between gap-2"><b className="font-mono text-[15px]" dir="ltr">{r.serial}</b><StockChip s={r.status} /></span>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted"><bdi>{meterTeam(r) ?? "—"}</bdi>{r.task_id && <> · <bdi>{r.task_id}</bdi></>}{r.customer_name && <> · <bdi>{r.customer_name}</bdi></>}</span>
                {!r.in_stock && <small className="block text-[11.5px] font-semibold text-warn">{t("skNoRecord")}</small>}
              </button>
            ))}
          </div>
          {shown.length > limit && <div className="mt-3 text-center"><button type="button" onClick={() => setLimit((n) => n + PAGE)} className="rounded-ctl border border-line px-4 py-2 text-[13px] font-semibold text-navy">{fill(t("skMore"), { n: shown.length - limit })}</button></div>}
        </>
      )}
    </div>
  );

  return (
    <div>
      {failed && !rows ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("hxLoadFailed")}</p>
      ) : !rows ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <>
          {head}
          {view === "teams" ? <TeamsView teams={teamRows} att={att} onOpen={(s) => { setView("meters"); setOpen(s); }} />
            : view === "moves" ? <MovesView batches={batches} names={names} canAct={canAct} onUndone={(msg) => { setToast(msg); void load(); }} />
            : (
              <div className={narrow ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]" : ""}>
                {meters}
                {openRow && (
                  <div className={wide ? "sticky top-0 h-[calc(100vh-150px)] min-h-[480px]" : ""}>
                    <StockPanel key={openRow.serial} meter={openRow} wide={wide} onClose={() => setOpen(null)} />
                  </div>
                )}
              </div>
            )}
        </>
      )}
      {moving && <MoveDialog teams={teams} onClose={() => { setMoving(false); void load(); }} onSaved={(b) => { setToast(fill(t("skSaved"), { code: b.code, n: b.meter_count })); void load(); }} />}
      {finding && <ScanDialog onClose={() => setFinding(false)} onUse={found} />}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
