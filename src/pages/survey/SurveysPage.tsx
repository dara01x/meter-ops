import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { iraqDay } from "@/lib/dates";
import { makeXlsx, saveFile } from "@/lib/xlsx";
import { useSavedState } from "@/lib/useSavedState";
import { personNames } from "@/data/lists";
import { listNetworkOptions } from "@/data/tasks";
import { listSurveys, surveyCounts, surveyDay, surveysSheet, type Survey, type SurveyResult } from "@/data/surveys";
import { RESULT_DOT, SurveyCard } from "./SurveyBits";

const SurveyMap = lazy(() => import("./SurveyMap"));

type Filters = { result: "" | SurveyResult; collector: string; period: "today" | "7" | "30" | "all"; notNizami: boolean; houses: boolean };
const PERIODS: [Filters["period"], StringKey][] = [["today", "svPerToday"], ["7", "svPer7"], ["30", "svPer30"], ["all", "svPerAll"]];

// The office's view of the bill collector surveys (2026-12-22): planner, engineer, manager and admin.
// The approved "office map": counts per result (click to filter), filters, the houses layer, Excel, a card per point.
export function SurveysPage() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Survey[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [lookup, setLookup] = useState<Map<number, string>>(new Map());
  const [f, setF] = useSavedState<Filters>("surveys", { result: "", collector: "", period: "all", notNizami: false, houses: true });
  const [sel, setSel] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await listSurveys(); setRows(r); setFailed(false);
      const ids = [...new Set(r.map((x) => x.collector_id).filter((x): x is string => !!x))];
      if (ids.length) setNames(await personNames(ids).catch(() => ({})));
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { listNetworkOptions().then((o) => setLookup(o.all)).catch(() => {}); }, []);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 120_000);
    return () => clearInterval(id);
  }, [load]);

  const since = f.period === "all" ? "" : iraqDay(f.period === "today" ? 0 : -(Number(f.period) - 1));
  const base = useMemo(() => (rows ?? []).filter((r) => (!f.collector || r.collector_id === f.collector) && (!since || surveyDay(r.surveyed_at) >= since) && (!f.notNizami || r.nizami === false)), [rows, f.collector, f.notNizami, since]);
  const counts = useMemo(() => surveyCounts(base), [base]);
  const shown = useMemo(() => (f.result ? base.filter((r) => r.result === f.result) : base), [base, f.result]);
  const collectors = useMemo(() => [...new Set((rows ?? []).map((r) => r.collector_id).filter((x): x is string => !!x))], [rows]);
  const open = shown.find((r) => r.id === sel) ?? null;
  const up = <K extends keyof Filters>(k: K, v: Filters[K]) => { setF((x) => ({ ...x, [k]: v })); setSel(null); };
  const name = (id: number | null) => (id === null ? "" : lookup.get(id) ?? "");
  const excel = () => saveFile(makeXlsx([{ name: "Surveys", rows: surveysSheet(shown, names, name), rtl: true }]), `surveys-${iraqDay()}.xlsx`);

  const select = "h-10 w-full rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";
  const side = (
    <div className="flex flex-col gap-3 rounded-tile border border-line bg-paper p-3.5 lg:w-[290px] lg:flex-none">
      <b className="text-[14px]">{t("svCountsT")}</b>
      <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
        {(["tajawuz", "not_matching", "matching"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={f.result === k} onClick={() => up("result", f.result === k ? "" : k)}
            className={`flex items-center justify-between gap-2 rounded-ctl border px-3 py-2 text-[13.5px] ${f.result === k ? "border-navy bg-navy-50 font-semibold" : "border-line bg-paper"}`}>
            <span className="flex items-center gap-2"><i className="inline-block h-3 w-3 rounded-full" style={{ background: RESULT_DOT[k] }} />{t(`svRes_${k}`)}</span><b>{counts[k]}</b>
          </button>
        ))}
        <div className="flex items-center justify-between px-3 py-1 text-[13px] text-muted"><span>{t("svAll")}</span><b className="text-ink">{counts.all}</b></div>
      </div>
      <label className="text-[12.5px] font-semibold text-muted" htmlFor="sv-col">{t("svCollector")}</label>
      <select id="sv-col" value={f.collector} onChange={(e) => up("collector", e.target.value)} className={select} dir="auto">
        <option value="">{t("svAllCollectors")}</option>
        {collectors.map((id) => <option key={id} value={id}>{names[id] ?? "—"}</option>)}
      </select>
      <select value={f.period} onChange={(e) => up("period", e.target.value as Filters["period"])} aria-label={t("svPerAll")} className={select}>
        {PERIODS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
      </select>
      <label className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={f.notNizami} onChange={(e) => up("notNizami", e.target.checked)} className="h-4 w-4" />{t("svOnlyNotNizami")}</label>
      <label className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={f.houses} onChange={(e) => up("houses", e.target.checked)} className="h-4 w-4" />{t("svHouses")}</label>
      <button type="button" disabled={!shown.length} onClick={excel} className="mt-auto flex h-10 items-center justify-center gap-1.5 rounded-ctl border border-line bg-paper text-[13px] font-semibold disabled:opacity-50"><Icon name="download" className="h-4 w-4" />{t("rvExcel")}</button>
    </div>
  );

  return (
    <div className="flex flex-col gap-3 lg:flex-row">
      {side}
      <div className="relative min-w-0 flex-1">
        {failed && !rows ? <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-bad">{t("svLoadFailed")}</p> : (
          <>
            <Suspense fallback={<div className="h-[calc(100vh-170px)] min-h-[460px] animate-pulse rounded-tile bg-paper-3" />}>
              <SurveyMap surveys={shown} houses={f.houses} me={null} selected={sel} onPick={setSel} className="h-[calc(100vh-170px)] min-h-[460px] rounded-tile border border-line" />
            </Suspense>
            {rows && !rows.length && <p className="absolute inset-x-3 top-3 m-0 rounded-ctl bg-paper/95 px-3 py-2 text-center text-[13px] text-muted shadow-float">{t("svNone")}</p>}
            {open && <div className="absolute bottom-3 start-3 z-10 w-[min(360px,calc(100%-24px))]"><SurveyCard s={open} who={open.collector_id ? names[open.collector_id] : undefined}
              place={[name(open.transformer_id), name(open.feeder_id)].filter(Boolean).join(" · ")} onClose={() => setSel(null)} /></div>}
          </>
        )}
      </div>
    </div>
  );
}
