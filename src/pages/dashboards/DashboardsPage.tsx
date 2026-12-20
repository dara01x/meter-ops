import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { iraqDay } from "@/lib/dates";
import { makeXlsx, saveFile } from "@/lib/xlsx";
import { usePerson } from "@/app/session";
import { dashField, dashMap, dashMonitor, dashOverview, dashTeams, dashTech, type DashField, type DashMap, type DashMonitor, type DashOverview, type DashTech } from "@/data/dash";
import { Toast } from "@/pages/users/Toast";
import { dm, PERIODS, periodRange, workbook, workbook2, type Period } from "./dashModel";
import { Overview } from "./Overview";
import { FieldView } from "./FieldView";
import { MapView } from "./MapView";
import { MonitorView } from "./MonitorView";
import { TechView } from "./TechView";

type Tab = "overview" | "field" | "map" | "monitor" | "tech";
type Data = { overview: DashOverview; field: DashField; map: DashMap; monitor: DashMonitor; tech: DashTech };
const KEY = "mo-db";
const ALL: Tab[] = ["overview", "field", "map", "monitor", "tech"];
const LABEL: Record<Tab, "dbOverview" | "dbField" | "dbMapTab" | "dbMonTab" | "dbTkTab"> = { overview: "dbOverview", field: "dbField", map: "dbMapTab", monitor: "dbMonTab", tech: "dbTkTab" };
const FETCH: { [K in Tab]: (f: string | null, t: string | null, team: string | null) => Promise<Data[K]> } = {
  overview: dashOverview, field: dashField, map: dashMap, monitor: dashMonitor, tech: dashTech,
};

// The Dashboards page (phases 28-29): five dashboards counted by the database for the chosen period and team, the
// open one refreshed every minute, all exported to one Excel file. Manager, admin and planner see all five; the
// control room sees meter monitoring and technical work.
export function DashboardsPage() {
  const { t } = useLanguage();
  const me = usePerson();
  const tabs = me.role === "control" ? (["monitor", "tech"] as Tab[]) : ALL;
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as { tab?: Tab; period?: Period }; } catch { return {}; } }, []);
  const [tab, setTab] = useState<Tab>(saved.tab && tabs.includes(saved.tab) ? saved.tab : tabs[0]);
  const [period, setPeriod] = useState<Period>(saved.period && PERIODS.includes(saved.period) && saved.period !== "custom" ? saved.period : "7");
  const [custom, setCustom] = useState({ from: iraqDay(-6), to: iraqDay(0) });
  const [team, setTeam] = useSavedState("dash-team", "");
  const [teams, setTeams] = useState<string[]>([]);
  const [data, setData] = useState<{ [K in Tab]?: { v: Data[K]; key: string } }>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const run = useRef(0);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ tab, period })); } catch { /* this visit only */ } }, [tab, period]);
  useEffect(() => { dashTeams().then(setTeams).catch(() => setTeams([])); }, []);

  const range = periodRange(period, custom);
  const key = `${range.from}|${range.to}|${team}`;
  // Only the open dashboard is asked for (and again every minute); Excel asks for the others when needed.
  const fetchTab = useCallback(async <K extends Tab>(k: K): Promise<Data[K]> => {
    const v = await FETCH[k](range.from, range.to, team || null) as Data[K];
    setData((d) => ({ ...d, [k]: { v, key } }));
    return v;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    const id = ++run.current;
    setBusy(true);
    try { await fetchTab(tab); if (id === run.current) setFailed(false); }
    catch { if (id === run.current) setFailed(true); }
    finally { if (id === run.current) setBusy(false); }
  }, [fetchTab, tab]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const cur = data[tab];
  const span = (cur?.v && "from" in cur.v) ? { from: cur.v.from, to: cur.v.to } : { from: range.from, to: range.to };
  const spanText = span.from && span.to ? (span.from === span.to ? dm(span.from) : `${dm(span.from)} – ${dm(span.to)}`) : "";
  const [exporting, setExporting] = useState(false);
  const exportXl = async () => {
    setExporting(true);
    try {
      const get = async <K extends Tab>(k: K): Promise<Data[K] | undefined> =>
        !tabs.includes(k) ? undefined : data[k]?.key === key ? (data[k]!.v as Data[K]) : fetchTab(k);
      const [o, f, m, v, k] = await Promise.all([get("overview"), get("field"), get("map"), get("monitor"), get("tech")]);
      const filters = { period: `${t(`dbP_${period}`)}${spanText ? ` (${spanText})` : ""}`, team: team || t("dbAllTeams") };
      // The control room has no overview: its file starts with a short summary of the filters.
      const head = o && f ? workbook(t, o, f, filters)
        : [{ name: t("dbXlSummary"), rows: [[t("dbXlWhat"), t("dbXlValue")], [t("dbPeriod"), filters.period], [t("dbTeam"), filters.team]] }];
      const sheets = [...head, ...workbook2(t, { m, v, k })];
      const from = o?.from ?? v?.from ?? k?.from ?? span.from ?? "", to = o?.to ?? v?.to ?? k?.to ?? span.to ?? "";
      saveFile(makeXlsx(sheets), `dashboard-${from}-to-${to}${team ? `-${team.replace(/\s+/g, "")}` : ""}.xlsx`);
      setToast(t("dbSaved"));
    } catch { setFailed(true); }
    finally { setExporting(false); }
  };

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-[12.5px] ${on ? "bg-navy font-semibold text-white" : "border border-line bg-paper"}`;
  const input = "h-9 rounded-ctl border border-line bg-paper px-2 text-[13px] outline-none focus:border-navy-600";
  const stale = !!cur && cur.key !== key;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex gap-0.5 rounded-ctl bg-paper-3 p-[3px]" role="group">
          {tabs.map((v) => (
            <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v}
              className={`whitespace-nowrap rounded-[9px] px-3 py-1.5 text-[13px] font-semibold ${tab === v ? "bg-paper text-navy shadow-card" : "text-muted"}`}>
              {t(LABEL[v])}
            </button>
          ))}
        </span>
        <span className="hidden flex-1 md:block" />
        <button type="button" onClick={() => void exportXl()} disabled={exporting}
          className="inline-flex h-10 items-center gap-1.5 rounded-ctl bg-navy px-4 text-[13px] font-semibold text-white disabled:opacity-50">
          <Icon name="download" className="h-4 w-4" />{t("dbExport")}
        </button>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label={t("dbPeriod")}>
        {PERIODS.map((p) => <button key={p} type="button" onClick={() => setPeriod(p)} aria-pressed={period === p} className={chip(period === p)}>{t(`dbP_${p}`)}</button>)}
        {period === "custom" && (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1 text-[12px] text-muted">{t("dbFrom")}<input type="date" value={custom.from} max={iraqDay(0)} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className={input} /></label>
            <label className="inline-flex items-center gap-1 text-[12px] text-muted">{t("dbTo")}<input type="date" value={custom.to} max={iraqDay(0)} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className={input} /></label>
          </span>
        )}
        <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label={t("dbTeam")} className="h-9 rounded-ctl border border-line bg-paper px-3 text-[13px] outline-none">
          <option value="">{t("dbAllTeams")}</option>{teams.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        {spanText && <small className="text-[12px] text-muted" dir="ltr">{spanText}</small>}
        {(busy || exporting) && <small className="text-[12px] text-muted">{t("loading")}</small>}
      </div>
      {failed && !cur ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("hxLoadFailed")}</p>
      ) : !cur ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <div className={stale ? "opacity-60 transition-opacity" : ""}>
          {failed && <p className="mb-3 rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-3 text-[13px] text-[#a4402c]">{t("hxLoadFailed")}</p>}
          {tab === "overview" ? <Overview o={cur.v as DashOverview} /> : tab === "field" ? <FieldView f={cur.v as DashField} />
            : tab === "map" ? <MapView m={cur.v as DashMap} fitKey={cur.key} /> : tab === "monitor" ? <MonitorView v={cur.v as DashMonitor} />
            : <TechView k={cur.v as DashTech} />}
        </div>
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
