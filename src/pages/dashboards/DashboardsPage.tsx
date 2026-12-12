import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { iraqDay } from "@/lib/dates";
import { makeXlsx, saveFile } from "@/lib/xlsx";
import { dashField, dashOverview, dashTeams, type DashField, type DashOverview } from "@/data/dash";
import { Toast } from "@/pages/users/Toast";
import { dm, PERIODS, periodRange, workbook, type Period } from "./dashModel";
import { Overview } from "./Overview";
import { FieldView } from "./FieldView";

type Tab = "overview" | "field";
const KEY = "mo-db";

// The Dashboards page (phase 28): an overview for management and field operations for the teams, counted by the
// database for the chosen period and team, refreshed every minute, and exported to Excel. Manager, admin and planner.
export function DashboardsPage() {
  const { t } = useLanguage();
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as { tab?: Tab; period?: Period }; } catch { return {}; } }, []);
  const [tab, setTab] = useState<Tab>(saved.tab === "field" ? "field" : "overview");
  const [period, setPeriod] = useState<Period>(saved.period && PERIODS.includes(saved.period) && saved.period !== "custom" ? saved.period : "7");
  const [custom, setCustom] = useState({ from: iraqDay(-6), to: iraqDay(0) });
  const [team, setTeam] = useState("");
  const [teams, setTeams] = useState<string[]>([]);
  const [data, setData] = useState<{ o: DashOverview; f: DashField; key: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const run = useRef(0);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ tab, period })); } catch { /* this visit only */ } }, [tab, period]);
  useEffect(() => { dashTeams().then(setTeams).catch(() => setTeams([])); }, []);

  const range = periodRange(period, custom);
  const key = `${range.from}|${range.to}|${team}`;
  const load = useCallback(async () => {
    const id = ++run.current;
    setBusy(true);
    try {
      const [o, f] = await Promise.all([dashOverview(range.from, range.to, team || null), dashField(range.from, range.to, team || null)]);
      if (id === run.current) { setData({ o, f, key }); setFailed(false); }
    } catch { if (id === run.current) setFailed(true); }
    finally { if (id === run.current) setBusy(false); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const periodText = () => {
    const o = data?.o;
    const span = o?.from && o?.to ? (o.from === o.to ? dm(o.from) : `${dm(o.from)} – ${dm(o.to)}`) : "";
    return `${t(`dbP_${period}`)}${span ? ` (${span})` : ""}`;
  };
  const exportXl = () => {
    if (!data) return;
    const sheets = workbook(t, data.o, data.f, { period: periodText(), team: team || t("dbAllTeams") });
    const from = data.o.from ?? "", to = data.o.to ?? "";
    saveFile(makeXlsx(sheets), `dashboard-${from}-to-${to}${team ? `-${team.replace(/\s+/g, "")}` : ""}.xlsx`);
    setToast(t("dbSaved"));
  };

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-[12.5px] ${on ? "bg-navy font-semibold text-white" : "border border-line bg-paper"}`;
  const input = "h-9 rounded-ctl border border-line bg-paper px-2 text-[13px] outline-none focus:border-navy-600";
  const stale = data && data.key !== key;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex gap-0.5 rounded-ctl bg-paper-3 p-[3px]" role="group">
          {(["overview", "field"] as Tab[]).map((v) => (
            <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v}
              className={`rounded-[9px] px-3 py-1.5 text-[13px] font-semibold ${tab === v ? "bg-paper text-navy shadow-card" : "text-muted"}`}>
              {t(v === "overview" ? "dbOverview" : "dbField")}
            </button>
          ))}
        </span>
        <span className="hidden flex-1 md:block" />
        <button type="button" onClick={exportXl} disabled={!data || !!stale}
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
        {data?.o.from && <small className="text-[12px] text-muted" dir="ltr">{data.o.from === data.o.to ? dm(data.o.from) : `${dm(data.o.from)} – ${dm(data.o.to!)}`}</small>}
        {busy && <small className="text-[12px] text-muted">{t("loading")}</small>}
      </div>
      {failed && !data ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("hxLoadFailed")}</p>
      ) : !data ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <div className={stale ? "opacity-60 transition-opacity" : ""}>
          {failed && <p className="mb-3 rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-3 text-[13px] text-[#a4402c]">{t("hxLoadFailed")}</p>}
          {tab === "overview" ? <Overview o={data.o} /> : <FieldView f={data.f} />}
        </div>
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
