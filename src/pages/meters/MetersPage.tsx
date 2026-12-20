import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { useSearchParams } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { readSheet } from "@/lib/readSheet";
import { lastReportColumns, listMeters, listReports, outdatedLimit, type CommReport, type ControlMeter, type HexingState } from "@/data/control";
import { listTickets, type Ticket } from "@/data/tickets";
import { openTicketByMeter } from "@/pages/tickets/ticketsModel";
import { Toast } from "@/pages/users/Toast";
import { ago, daysKey, metersShown, meterCounts, NO_FILTERS, sortMeters, type MeterFilters, type MeterSort } from "./metersModel";
import { MeterPanel } from "./MeterPanel";
import { CommReportDialog } from "./CommReportDialog";
import { ReportsDialog } from "./ReportsDialog";
import { Chip, HX_CHIP } from "./meterBits";
import { LimitDialog } from "./LimitDialog";
import type { ColorBy } from "./MetersMap";

// The map library loads only when the map view is opened.
const MetersMap = lazy(() => import("./MetersMap"));
const VIEW = "mo-mt-view";

const PAGE = 200;

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)"), f = () => setWide(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return wide;
};


// The control room's Meters page (phase 23): every accepted meter with its four statuses (accepted, HEXING,
// communicating, technical issue). Control room and admin update; office, engineers and managers only see.
// Phase 24: last update, the "outdated" mark and its limit, and a Table / Map switch.
export function MetersPage() {
  const { t, lang } = useLanguage();
  const me = usePerson();
  const canAct = me.role === "control" || me.role === "admin";
  const wide = useWide();
  const [rows, setRows] = useState<ControlMeter[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useSavedState<MeterFilters>("meters", NO_FILTERS);
  const [limit, setLimit] = useState(PAGE);
  const [sp, setSp] = useSearchParams();
  const [open, setOpen] = useState<string | null>(() => sp.get("open"));
  const [tickets, setTickets] = useState<Map<string, Ticket>>(() => new Map());
  const [toast, setToast] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ name: string; table: string[][]; remembered: unknown } | null>(null);
  const [reports, setReports] = useState<CommReport[] | null>(null);
  const [showReports, setShowReports] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"table" | "map">(() => (localStorage.getItem(VIEW) === "map" ? "map" : "table"));
  const [sort, setSort] = useSavedState<MeterSort>("meters-sort", "accepted");
  const [colorBy, setColorBy] = useSavedState<ColorBy>("meters-color", "comm");
  const [days, setDays] = useState<number | null>(null);
  const [showLimit, setShowLimit] = useState(false);
  useEffect(() => { try { localStorage.setItem(VIEW, view); } catch { /* this visit only */ } }, [view]);
  const dText = (n: number) => { const [k, v] = daysKey(n); return t(k).replace("{n}", v); };

  const load = useCallback(async () => {
    try {
      const [m, r, l, k] = await Promise.all([listMeters(), canAct ? listReports() : Promise.resolve([]), outdatedLimit().catch(() => null), listTickets().catch(() => null)]);
      setRows(m); setReports(r); setFailed(false);
      if (k) setTickets(openTicketByMeter(k));
      if (l) setDays(l.days);
    } catch { setFailed(true); }
  }, [canAct]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (sp.has("open")) setSp({}, { replace: true }); }, [sp, setSp]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible" && !upload && !showReports && !showLimit) void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load, upload, showReports, showLimit]);

  const teams = useMemo(() => [...new Set((rows ?? []).map((r) => r.team))].sort(), [rows]);
  const feeders = useMemo(() => [...new Set((rows ?? []).map((r) => r.feeder ?? "").filter(Boolean))].sort(), [rows]);
  const shown = useMemo(() => sortMeters(metersShown(rows ?? [], f), sort), [rows, f, sort]);
  const counts = useMemo(() => meterCounts(rows ?? []), [rows]);
  const up = <K extends keyof MeterFilters>(k: K, v: MeterFilters[K]) => { setF((x) => ({ ...x, [k]: v })); setLimit(PAGE); };
  const card = (only: Partial<MeterFilters>) => { setF({ ...NO_FILTERS, q: f.q, ...only }); setLimit(PAGE); };
  const cardOn = (only: Partial<MeterFilters>) => {
    const want = { ...NO_FILTERS, q: f.q, ...only };
    return (Object.keys(want) as (keyof MeterFilters)[]).every((k) => want[k] === f[k]);
  };

  const chosen = async (file: File | undefined) => {
    if (pick.current) pick.current.value = "";
    if (!file) return;
    try {
      const [table, remembered] = await Promise.all([readSheet(file), lastReportColumns().catch(() => null)]);
      if (table.length < 2) return setToast(t("hxUpEmpty"));
      setUpload({ name: file.name, table, remembered });
    } catch (e) { setToast(t(e instanceof Error && e.message === "old-xls" ? "hxUpOldXls" : "hxUpReadFailed")); }
  };

  const hx = (r: ControlMeter) => {
    const [k, c, ic] = HX_CHIP[r.hexing];
    return <><Chip cls={c} icon={ic} text={t(k)} />{r.hexing_file && r.hexing !== "not_sent" && <small className="mt-0.5 block text-[11px] text-muted"><bdi>{r.hexing_file}</bdi></small>}</>;
  };
  const comm = (r: ControlMeter) => r.comm === null ? <Chip cls="bg-paper-3 text-muted" text={t("mtCommNone")} /> : (
    <>
      <Chip cls={r.comm ? "bg-[#e5f3ea] text-ok" : "bg-[#fbe9e3] text-bad"} icon={r.comm ? "check" : "x"} text={t(r.comm ? "mtComm1" : "mtComm0")} />
      {r.comm_at && <small className="mt-0.5 block text-[11px] text-muted">{t("mtCheckedOn").replace("{d}", fmtDateTime(r.comm_at).slice(0, 10))}</small>}
    </>
  );
  const oldChip = <Chip cls="border border-dashed border-gold bg-[#fff1d6] text-warn" icon="clock" text={t("mtOld")} />;
  const upd = (r: ControlMeter) => (
    <span title={r.updated_at ? fmtDateTime(r.updated_at) : undefined}>
      {r.outdated && oldChip}
      <small className={`block text-[11.5px] ${r.outdated ? "mt-0.5 text-muted" : "text-ink"}`}>{ago(r.updated_at, lang)}</small>
    </span>
  );
  const issue = (r: ControlMeter) => !r.issue_id ? <span className="text-muted">—</span> : (
    <><Chip cls="bg-[#fbf1de] text-[#8a5f13]" icon="alert" text={t("mtIssueOpen")} />
      {r.issue_reason && <small className="mt-0.5 block text-[11px] text-muted">{t(`mtR_${r.issue_reason}` as StringKey)}</small>}
      {tickets.get(r.id) && <small className="mt-0.5 block text-[11px] font-semibold text-navy"><bdi>{tickets.get(r.id)!.code}</bdi></small>}</>
  );

  const select = "h-10 rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";
  const cards: [string, number, Partial<MeterFilters>, string][] = [
    [t("mtAccepted"), counts.all, {}, "text-ink"],
    [t("mtRegistered"), counts.registered, { hexing: "registered" }, "text-[#1d5a9c]"],
    [t("mtCommYes"), counts.yes, { comm: "yes" }, "text-ok"],
    [t("mtCommNo"), counts.no, { comm: "no" }, "text-bad"],
    [t("mtOutdated"), counts.old, { old: "yes" }, "text-warn"],
    [t("mtIssuesOpen"), counts.issues, { issue: "open" }, "text-[#8a5f13]"],
  ];

  const openRow = rows?.find((r) => r.id === open) ?? null;
  const list = (
    <div className="min-w-0">
      <div className={`mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 ${openRow && wide ? "2xl:grid-cols-6" : "xl:grid-cols-6"}`}>
        {cards.map(([label, n, only, c]) => {
          const on = cardOn(only);
          return (
            <button key={label} type="button" onClick={() => card(only)} aria-pressed={on}
              className={`rounded-tile border bg-paper px-3 py-2 text-start text-[12px] text-muted ${on ? "border-navy shadow-[inset_0_0_0_1px_#051e39]" : "border-line"}`}>
              <b className={`block text-[20px] leading-tight ${c}`}>{n.toLocaleString("en")}</b>{label}
            </button>
          );
        })}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="me-auto inline-flex gap-0.5 rounded-ctl bg-paper-3 p-[3px]" role="group" aria-label={`${t("mtViewTable")} / ${t("mtViewMap")}`}>
          {(["table", "map"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={`inline-flex items-center gap-1.5 rounded-[9px] px-3.5 py-1.5 text-[13px] font-semibold ${view === v ? "bg-paper text-navy shadow-soft" : "text-muted"}`}>
              <Icon name={v === "map" ? "pin" : "records"} className="h-4 w-4" />{t(v === "map" ? "mtViewMap" : "mtViewTable")}
            </button>
          ))}
        </span>
        {view === "table" ? (
          <select value={sort} onChange={(e) => setSort(e.target.value as MeterSort)} aria-label={t("mtSortAccepted")} className={select}>
            <option value="accepted">{t("mtSortAccepted")}</option><option value="new">{t("mtSortNew")}</option><option value="old">{t("mtSortOld")}</option>
          </select>
        ) : (
          <select value={colorBy} onChange={(e) => setColorBy(e.target.value as ColorBy)} aria-label={t("mtColorBy").replace("{c}", "")} className={select}>
            {([["comm", "mtColComm"], ["hexing", "mtColHexing"], ["issue", "mtColIssue"]] as [ColorBy, StringKey][]).map(([v, k]) => <option key={v} value={v}>{t("mtColorBy").replace("{c}", t(k))}</option>)}
          </select>
        )}
        {days !== null && (
          <button type="button" onClick={() => setShowLimit(true)} className="inline-flex h-10 items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 text-[12.5px] text-muted">
            <Icon name="clock" className="h-4 w-4" />{t("mtLimitBtn").replace("{d}", dText(days))}
          </button>
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={f.team} onChange={(e) => up("team", e.target.value)} aria-label={t("allTeams")} className={select} dir="auto"><option value="">{t("allTeams")}</option>{teams.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <select value={f.feeder} onChange={(e) => up("feeder", e.target.value)} aria-label={t("mtAllFeeders")} className={select} dir="auto"><option value="">{t("mtAllFeeders")}</option>{feeders.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <select value={f.hexing} onChange={(e) => up("hexing", e.target.value as MeterFilters["hexing"])} aria-label={t("mtAllHexing")} className={select}>
          <option value="">{t("mtAllHexing")}</option>{(Object.keys(HX_CHIP) as HexingState[]).map((k) => <option key={k} value={k}>HEXING: {t(HX_CHIP[k][0])}</option>)}
        </select>
        <select value={f.comm} onChange={(e) => up("comm", e.target.value as MeterFilters["comm"])} aria-label={t("mtAllComm")} className={select}>
          <option value="">{t("mtAllComm")}</option><option value="yes">{t("mtColComm")}: {t("mtComm1")}</option><option value="no">{t("mtColComm")}: {t("mtComm0")}</option><option value="none">{t("mtColComm")}: {t("mtCommNone")}</option>
        </select>
        <select value={f.issue} onChange={(e) => up("issue", e.target.value as MeterFilters["issue"])} aria-label={t("mtAllIssue")} className={select}>
          <option value="">{t("mtAllIssue")}</option><option value="open">{t("mtColIssue")}: {t("mtIssueOpen")}</option><option value="none">{t("mtColIssue")}: {t("mtIssueNone")}</option>
        </select>
        <div className="flex h-10 min-w-[200px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600">
          <span className="ms-3 text-muted"><Icon name="search" className="h-4 w-4" /></span>
          <input value={f.q} onChange={(e) => up("q", e.target.value)} placeholder={t("rvSearch")} aria-label={t("rvSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </div>
      </div>
      {view === "map" ? (
        <Suspense fallback={<div className="h-[calc(100vh-330px)] min-h-[420px] animate-pulse rounded-tile bg-paper-3" />}>
          <MetersMap rows={shown} colorBy={colorBy} selected={open} fitKey={JSON.stringify(f)} onPick={setOpen} />
        </Suspense>
      ) : !shown.length ? (
        <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{rows?.length ? t("mtEmpty") : t("mtNone")}</p>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-paper-2 text-xs text-muted">
                  {(["rvColNo", "rvColCustomer", ...(openRow && wide ? [] : ["hxColMeter", "colTeam"]), "mtColHexing", "mtColComm", "mtColIssue", "mtColUpd"] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((r) => (
                  <tr key={r.id} onClick={() => setOpen(r.id)} aria-selected={r.id === open}
                    className={`cursor-pointer border-t border-line ${r.id === open ? "bg-gold-50 shadow-[inset_3px_0_0_#d49836] rtl:shadow-[inset_-3px_0_0_#d49836]" : "hover:bg-paper-2"}`}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{r.task_id}</bdi></td>
                    <td className="max-w-[240px] px-3 py-2.5"><b className="block truncate font-semibold"><bdi>{r.customer_name || "—"}</bdi></b><small className="block text-[11.5px] text-muted"><bdi dir="ltr">{r.customer_account}</bdi></small></td>
                    {!(openRow && wide) && <td className="px-3 py-2.5 tabular-nums"><bdi dir="ltr">{r.new_serial}</bdi></td>}
                    {!(openRow && wide) && <td className="whitespace-nowrap px-3 py-2.5"><bdi>{r.team}</bdi></td>}
                    <td className="px-3 py-2.5">{hx(r)}</td>
                    <td className="px-3 py-2.5">{comm(r)}</td>
                    <td className="px-3 py-2.5">{issue(r)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{upd(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 md:hidden">
            {shown.slice(0, limit).map((r) => (
              <button key={r.id} type="button" onClick={() => setOpen(r.id)} className="rounded-tile border border-line bg-paper p-3 text-start shadow-card">
                <b className="block truncate text-[14.5px]"><bdi>{r.customer_name || r.customer_account}</bdi></b>
                <span className="block text-[12px] text-muted"><bdi>{r.task_id}</bdi> · <bdi>{r.team}</bdi> · <bdi dir="ltr">{r.new_serial}</bdi></span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  <Chip cls={HX_CHIP[r.hexing][1]} icon={HX_CHIP[r.hexing][2]} text={`HEXING: ${t(HX_CHIP[r.hexing][0])}`} />
                  {r.comm === null ? <Chip cls="bg-paper-3 text-muted" text={t("mtCommNone")} /> : <Chip cls={r.comm ? "bg-[#e5f3ea] text-ok" : "bg-[#fbe9e3] text-bad"} icon={r.comm ? "check" : "x"} text={t(r.comm ? "mtComm1" : "mtComm0")} />}
                  {r.issue_id && <Chip cls="bg-[#fbf1de] text-[#8a5f13]" icon="alert" text={t(`mtR_${r.issue_reason}` as StringKey)} />}
                  {r.outdated && oldChip}
                </span>
                <small className="mt-1 block text-[11.5px] text-muted">{t("mtColUpd")}: {ago(r.updated_at, lang)}</small>
              </button>
            ))}
          </div>
          {view === "table" && shown.length > limit && (
            <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="mt-3 w-full rounded-ctl border border-line bg-paper py-2.5 text-[13px] font-semibold text-navy">
              {t("mtMore").replace("{n}", String(shown.length - limit))}
            </button>
          )}
        </>
      )}
    </div>
  );

  return (
    <div>
      {canAct && (
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={() => setShowReports(true)} className="inline-flex items-center gap-2 rounded-ctl border border-line bg-paper px-3.5 py-1.5 text-[13px] font-semibold text-ink">
            <Icon name="file" className="h-4 w-4" />{t("mtReports").replace("{n}", String(reports?.length ?? 0))}
          </button>
          <button type="button" onClick={() => pick.current?.click()} className="inline-flex items-center gap-2 rounded-ctl border-[1.5px] border-navy bg-navy px-3.5 py-1.5 text-[13px] font-semibold text-white">
            <Icon name="upload" className="h-4 w-4" />{t("mtUpload")}
          </button>
          <input ref={pick} type="file" hidden accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void chosen(e.target.files?.[0])} />
        </div>
      )}
      {failed && !rows ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("hxLoadFailed")}</p>
      ) : !rows ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <div className={openRow && wide ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]" : ""}>
          {list}
          {openRow && (
            <div className={wide ? "sticky top-0 h-[calc(100vh-150px)] min-h-[480px]" : ""}>
              <MeterPanel key={`${openRow.id}-${openRow.comm}-${openRow.comm_at}-${openRow.issue_id}-${tickets.get(openRow.id)?.id}`} meter={openRow} ticket={tickets.get(openRow.id) ?? null} canAct={canAct} wide={wide}
                onClose={() => setOpen(null)} onChanged={(msg) => { setToast(msg); void load(); }} />
            </div>
          )}
        </div>
      )}
      {upload && <CommReportDialog name={upload.name} table={upload.table} remembered={upload.remembered} onClose={() => setUpload(null)}
        onSaved={(r) => { setUpload(null); setToast(t("mtRepSavedToast").replace("{y}", String(r.communicating)).replace("{n}", String(r.not_communicating))); void load(); }} />}
      {showReports && reports && <ReportsDialog reports={reports} onClose={() => setShowReports(false)}
        onUndone={(r) => { setToast(t("mtRepUndoneToast").replace("{f}", r.file_name)); void load(); }} />}
      {showLimit && days !== null && rows && <LimitDialog days={days} rows={rows} canAct={canAct} onClose={() => setShowLimit(false)}
        onSaved={(d) => { setShowLimit(false); setDays(d); setToast(t("mtLimSaved").replace("{d}", dText(d))); void load(); }} />}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
