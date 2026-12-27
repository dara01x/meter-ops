import { useCallback, useEffect, useMemo, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { listReview, recordsSheet, sealsSheet, type ReviewRow } from "@/data/review";
import { personNames } from "@/data/lists";
import { makeXlsx, saveFile } from "@/lib/xlsx";
import { iraqDay } from "@/lib/dates";
import { Toast } from "@/pages/users/Toast";
import { ReviewPanel, flagText } from "./ReviewPanel";
import { EncPill, EqNum, StatePill } from "./ReviewBits";
import { afterAction, buttonCounts, feederGroups, neighbour, shownRows, stateOf, tabCounts, type Filters, type Range, type Tab } from "./reviewModel";

const TABS: [Tab, StringKey][] = [["pending", "rvTabPending"], ["returned", "rvTabReturned"], ["approved", "rvTabApproved"], ["all", "rvTabAll"]];
const RANGES: [Range, StringKey][] = [["7d", "rvRange7"], ["30d", "rvRange30"], ["all", "rvRangeAll"]];
const TYPES: [string, StringKey][] = [["single_phase", "ifSingle"], ["three_phase", "ifThree"], ["ct", "ifCt"]];
const TYPE_SHORT: Record<string, StringKey> = { single_phase: "ifSingle", three_phase: "ifThree", ct: "ifCt" };

const START: Filters = { tab: "pending", team: "", type: "", range: "30d", warnOnly: false, q: "", by: "", feeder: "", kind: "", note: false, from: "", to: "" };

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 768px)"), f = () => setWide(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return wide;
};

// The office review (phases 18-20): every record the field sent, with status tabs and filters; the chosen record opens
// beside the list (a full screen on the phone) with its photos, map, checks and history, to accept or return.
// Phase 31: readOnly = the viewer's and manager's Records page (all records, search, details, photos, Excel; no actions),
// and the supervisor's My records (the database gives them only their own meters; no team filter).
export function ReviewPage({ readOnly = false }: { readOnly?: boolean }) {
  const { t } = useLanguage();
  const { role } = usePerson();
  const canAct = !readOnly && (role === "reviewer" || role === "admin");
  const wide = useWide();
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setF] = useSavedState<Filters>(readOnly ? "records" : "review", { ...START, tab: readOnly ? "all" : "pending" });
  const [names, setNames] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const x = await listReview();
      if (role !== "supervisor") setNames(await personNames(x.map((r) => r.submitted_by)));
      setRows(x); setFailed(false);
    } catch { setFailed(true); }
  }, [role]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const teams = useMemo(() => [...new Set((rows ?? []).map((r) => r.team))].sort(), [rows]);
  const supers = useMemo(() => [...new Set((rows ?? []).map((r) => r.submitted_by))].filter((id) => names[id]).map((id) => ({ id, name: names[id] })).sort((a, b) => a.name.localeCompare(b.name, "ar")), [rows, names]);
  const feeders = useMemo(() => feederGroups(rows ?? []).options, [rows]);
  // A kept supervisor or feeder that is no longer in the records counts as "all".
  const f = useMemo<Filters>(() => ({ ...saved, by: supers.some((s) => s.id === saved.by) ? saved.by : "", feeder: feeders.some((x) => x.key === saved.feeder) ? saved.feeder : "" }), [saved, supers, feeders]);
  const counts = useMemo(() => tabCounts(rows ?? [], f), [rows, f]);
  const onButtons = useMemo(() => buttonCounts(rows ?? [], f), [rows, f]);
  const filtered = (Object.keys(START) as (keyof Filters)[]).some((k) => k !== "tab" && f[k] !== START[k]);
  const list = useMemo(() => shownRows(rows ?? [], f), [rows, f]);
  // The open record: the chosen one if it is still in the list, else (on a computer) the first.
  const openId = sel && list.some((r) => r.id === sel) ? sel : wide ? list[0]?.id ?? null : null;
  const open = list.find((r) => r.id === openId) ?? null;
  const at = open ? list.indexOf(open) : -1;
  const up = <K extends keyof Filters>(k: K, v: Filters[K]) => { setF((x) => ({ ...x, [k]: v })); setSel(null); };

  // One date filter with two ways in: picking days turns the period to "Chosen dates", picking a period clears the days.
  const setDates = (from: string, to: string) => { setF((x) => ({ ...x, from, to, range: from || to ? "dates" : START.range })); setSel(null); };
  const setRange = (range: Range) => { setF((x) => ({ ...x, range, from: "", to: "" })); setSel(null); };

  const done = (r: ReviewRow, kind: "approved" | "returned") => {
    // The record leaves this tab (unless it is "all"): open the next one, or the one before when it was the last.
    setSel(f.tab === "all" ? r.id : afterAction(list, r.id));
    setToast(t(kind === "approved" ? "rvDoneAccepted" : "rvDoneReturned").replace("{c}", r.task_id));
    void load();
  };
  const stale = () => { setToast(t("rvChanged")); void load(); };
  const changed = (msg: string) => { setToast(msg); void load(); };
  const deleted = (r: ReviewRow, msg: string) => { setSel(afterAction(list, r.id)); setRows((x) => (x ?? []).filter((y) => y.id !== r.id)); setToast(msg); void load(); };
  // Excel of the records on screen (same tab, filters and search), and the seals sheet laid out like the company's paper list.
  const [exporting, setExporting] = useState(false);
  const excel = async () => {
    setExporting(true);
    try { saveFile(makeXlsx([{ name: "Records", rows: await recordsSheet(list) }]), `installations-${iraqDay()}.xlsx`); } finally { setExporting(false); }
  };
  const seals = () => saveFile(makeXlsx([{ name: "Seals", rows: sealsSheet(list), rtl: true }]), `seals-${iraqDay()}.xlsx`);

  const warnBadge = (r: ReviewRow) => r.checks.length
    ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#fbf1de] px-2 py-0.5 text-[11.5px] font-semibold text-[#8a5f13]" title={r.checks.map((c) => flagText(t, c)).join(" · ")}><Icon name="alert" className="h-3 w-3" />{r.checks.length === 1 ? t("rvWarn1") : t("rvWarnN").replace("{n}", String(r.checks.length))}</span>
    : <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#e5f3ea] px-2 py-0.5 text-[11.5px] font-semibold text-ok"><Icon name="check" className="h-3 w-3" />{t("rvOk")}</span>;

  const select = "h-10 max-w-[200px] rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";
  const toggle = (label: StringKey, n: number, on: boolean, flip: () => void) => (
    <button type="button" aria-pressed={on} onClick={flip} className={`flex h-10 items-center gap-1.5 rounded-ctl border px-3 text-[13px] ${on ? "border-navy bg-navy font-semibold text-white" : "border-line bg-paper text-ink"}`}>{t(label)}<b className={`font-semibold ${on ? "" : "text-muted"}`}>{n}</b></button>
  );
  const head = (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={f.tab === k} onClick={() => up("tab", k)}
            className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] ${f.tab === k ? "border-navy bg-navy font-semibold text-white" : "border-line bg-paper text-muted"}`}>
            {t(l)}<b className={`rounded-full px-2 text-xs ${f.tab === k ? "bg-gold text-navy" : "bg-paper-2 text-ink"}`}>{counts[k]}</b>
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={f.range} onChange={(e) => setRange(e.target.value as Range)} aria-label={t("rvRange30")} className={select}>{RANGES.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}{f.range === "dates" && <option value="dates">{t("rvRangeDates")}</option>}</select>
        {role !== "supervisor" && (
          <span className="flex flex-wrap items-center gap-2" role="group">
            <label className="flex items-center gap-1.5 text-[13px] text-muted">{t("dbFrom")}<input type="date" dir="ltr" value={f.from} onChange={(e) => setDates(e.target.value, f.to)} className={`${select} text-ink`} /></label>
            <label className="flex items-center gap-1.5 text-[13px] text-muted">{t("dbTo")}<input type="date" dir="ltr" value={f.to} onChange={(e) => setDates(f.from, e.target.value)} className={`${select} text-ink`} /></label>
            <button type="button" onClick={() => setDates(iraqDay(), iraqDay())} className="h-10 rounded-ctl border border-line bg-paper px-3 text-[13px]">{t("dbP_today")}</button>
          </span>
        )}
        {role !== "supervisor" && <select value={f.team} onChange={(e) => up("team", e.target.value)} aria-label={t("allTeams")} className={select} dir="auto"><option value="">{t("allTeams")}</option>{teams.map((x) => <option key={x} value={x}>{x}</option>)}</select>}
        <select value={f.type} onChange={(e) => up("type", e.target.value)} aria-label={t("rvAllTypes")} className={select}><option value="">{t("rvAllTypes")}</option>{TYPES.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
        {role !== "supervisor" && (
          <>
            <select value={f.by} onChange={(e) => up("by", e.target.value)} aria-label={t("rvAllSup")} className={select} dir="auto"><option value="">{t("rvAllSup")}</option>{supers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <select value={f.feeder} onChange={(e) => up("feeder", e.target.value)} aria-label={t("allFeeders")} className={select} dir="auto"><option value="">{t("allFeeders")}</option>{feeders.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
            <span className="flex flex-wrap gap-2" role="group">
              {toggle("mtEncroach", onButtons.enc, f.kind === "enc", () => up("kind", f.kind === "enc" ? "" : "enc"))}
              {toggle("rvNormal", onButtons.normal, f.kind === "normal", () => up("kind", f.kind === "normal" ? "" : "normal"))}
              {toggle("rvHasNote", onButtons.note, f.note, () => up("note", !f.note))}
            </span>
          </>
        )}
        <button type="button" aria-pressed={f.warnOnly} onClick={() => up("warnOnly", !f.warnOnly)}
          className={`flex h-10 items-center gap-1.5 rounded-ctl border px-3 text-[13px] ${f.warnOnly ? "border-[#e2c58f] bg-[#fbf1de] font-semibold text-[#8a5f13]" : "border-line bg-paper text-muted"}`}><Icon name="alert" className="h-4 w-4" />{t("rvWarnOnly")}</button>
        <div className="flex h-10 min-w-[200px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600 md:max-w-[340px]">
          <span className="ms-3 text-muted"><Icon name="search" className="h-4 w-4" /></span>
          <input value={f.q} onChange={(e) => up("q", e.target.value)} placeholder={t("rvSearch")} aria-label={t("rvSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </div>
        {filtered && <button type="button" onClick={() => { setF((x) => ({ ...START, tab: x.tab })); setSel(null); }} className="flex h-10 items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 text-[13px] font-semibold"><Icon name="x" className="h-4 w-4" />{t("rvClear")}</button>}
        {(canAct || readOnly) && (
          <span className="flex gap-2 md:ms-auto">
            <button type="button" disabled={!list.length || exporting} onClick={() => void excel()} className="flex h-10 items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 text-[13px] font-semibold disabled:opacity-50"><Icon name="download" className="h-4 w-4" />{t("rvExcel")}</button>
            {canAct && <button type="button" disabled={!list.length} onClick={seals} className="flex h-10 items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 text-[13px] font-semibold disabled:opacity-50"><Icon name="file" className="h-4 w-4" />{t("rvSeals")}</button>}
          </span>
        )}
      </div>
    </>
  );

  const empty = <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{f.tab === "pending" && !filtered ? t("rvEmptyPending") : t("rvEmpty")}</p>;

  const table = (
    <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="bg-paper-2 text-xs text-muted">
            {(["rvColNo", "rvColCustomer", "colTeam", "rvColType", "rvColChecks", "colStatus"] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id} onClick={() => setSel(r.id)} aria-selected={r.id === openId}
              className={`cursor-pointer border-t border-line ${r.id === openId ? "bg-gold-50 shadow-[inset_3px_0_0_#d49836] rtl:shadow-[inset_-3px_0_0_#d49836]" : "hover:bg-paper-2"}`}>
              <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{r.task_id}</bdi></td>
              <td className="max-w-[220px] px-3 py-2.5"><b className="block truncate font-semibold"><bdi>{r.customer_name || "—"}</bdi></b>{r.is_encroachment && !r.customer_account ? <span className="mt-0.5 block"><EncPill /></span> : <small className="block text-[11.5px] text-muted"><EqNum v={r.customer_account} />{r.is_encroachment && <span className="ms-1.5"><EncPill /></span>}</small>}</td>
              <td className="whitespace-nowrap px-3 py-2.5"><bdi>{r.team}</bdi></td>
              <td className="whitespace-nowrap px-3 py-2.5">{t(TYPE_SHORT[r.meter_type])}</td>
              <td className="px-3 py-2.5">{warnBadge(r)}</td>
              <td className="px-3 py-2.5"><StatePill state={stateOf(r)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const cards = (
    <div className="flex flex-col gap-2 md:hidden">
      {list.map((r) => (
        <button key={r.id} onClick={() => setSel(r.id)} className="rounded-tile border border-line bg-paper p-3 text-start shadow-card">
          <span className="flex items-center justify-between gap-2"><b className="truncate text-[15px]"><bdi>{r.customer_name || r.customer_account}</bdi></b><StatePill state={stateOf(r)} /></span>
          <span className="mt-0.5 block text-[12px] text-muted"><bdi>{r.task_id}</bdi> · <bdi>{r.team}</bdi> · <bdi>{fmtDateTime(r.submitted_at)}</bdi></span>
          <span className="mt-2 flex flex-wrap items-center gap-1.5">{r.is_encroachment && <EncPill />}{warnBadge(r)}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div>
      {failed && !rows ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("rvLoadFailed")}</p>
      ) : !rows ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <>
          {head}
          <div className={open && wide ? "grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_400px]" : ""}>
            <div className="min-w-0">{list.length ? <>{table}{cards}</> : empty}</div>
            {open && (
              <div className={wide ? "sticky top-0 h-[calc(100vh-190px)] min-h-[480px]" : ""}>
                <ReviewPanel key={open.id} row={open} position={`${at + 1}/${list.length}`} hasPrev={!!neighbour(list, open.id, -1)} hasNext={!!neighbour(list, open.id, 1)} canAct={canAct} teams={teams}
                  onChanged={changed} onDeleted={deleted} onPrev={() => setSel(neighbour(list, open.id, -1))} onNext={() => setSel(neighbour(list, open.id, 1))} onClose={() => setSel(null)} onDone={done} onStale={stale} />
              </div>
            )}
          </div>
        </>
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
