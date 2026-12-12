import { lazy, Suspense, useMemo, useState } from "react";
import { usePerson } from "@/app/session";
import { ROLES } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import type { DashMap } from "@/data/dash";
import { MAP_COLORS } from "@/pages/map/mapModel";
import { Bars, Kpi, Panel, Table } from "./dashBits";
import { pct, pct1, POINT_CATS, RAMP, usedTransformers } from "./dashModel";
import { CAT_COLOR, teamColor, type Show } from "./dashColors";

const DashMapCanvas = lazy(() => import("./DashMapCanvas"));
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
const n = (x: number) => x.toLocaleString("en");
const TRS = 8;

// Map and distribution (phase 29): the meters of the period on the network map, coverage squares, the nearest
// transformer of each meter (the file's customer → transformer link is wrong, question 9) and position quality.
export function MapView({ m, fitKey }: { m: DashMap; fitKey: string }) {
  const { t } = useLanguage();
  const me = usePerson();
  const [show, setShow] = useState<Show>({ points: true, squares: true, trs: false });
  const [byTeam, setByTeam] = useState(false);
  const [allTrs, setAllTrs] = useState(false);
  const c = m.cards;
  const teams = useMemo(() => [...new Set(m.points.map((p) => p[3] ?? ""))].filter(Boolean).sort(), [m]);
  const used = usedTransformers(m);
  const trs = allTrs ? used : used.slice(0, TRS);
  const good = c.meters - c.no_gps - c.weak_gps;
  const toggle = (k: keyof Show) => setShow((s) => ({ ...s, [k]: !s[k] }));
  const chip = (on: boolean) => `rounded-[9px] px-2.5 py-1.5 text-[12px] font-semibold ${on ? "bg-navy text-white" : "bg-paper text-ink border border-line"}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi value={n(c.meters)} label={t("dbMpMeters")} sub={c.no_gps ? fill(t("dbMpNoGps"), { n: c.no_gps }) : ""} />
        <Kpi value={n(c.transformers_used)} label={t("dbMpTr")} sub={fill(t("dbMpOf"), { n: n(c.transformers) })} />
        <Kpi value={pct1(c.started_meters, c.started_customers)} label={t("dbMpStarted")} sub={fill(t("dbMpStartedSub"), { a: n(c.started_meters), b: n(c.started_customers) })} />
        <Kpi value={pct1(c.meters, c.customers)} label={t("dbMpAll")} sub={fill(t("dbMpOf"), { n: n(c.customers) })} />
        <Kpi value={n(c.weak_gps)} label={t("dbMpWeak")} sub={t("dbMpWeakSub")} tone={c.weak_gps ? "text-warn" : "text-ink"} />
        <Kpi value={n(c.outside)} label={t("dbMpOut")} sub={t("dbMpOutSub")} tone={c.outside ? "text-bad" : "text-ink"} />
      </div>

      <Panel title={t("dbMpMapT")} note={t("dbMpArea")}>
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex gap-1" role="group">
            {(["points", "squares", "trs"] as const).map((k) => (
              <button key={k} type="button" onClick={() => toggle(k)} aria-pressed={show[k]} className={chip(show[k])}>
                {t(k === "points" ? "dbMpPoints" : k === "squares" ? "dbMpSquares" : "dbMpTrs")}
              </button>
            ))}
          </span>
          <span className="mx-1 h-5 w-px bg-line" />
          <span className="inline-flex gap-1" role="group">
            {[false, true].map((v) => (
              <button key={String(v)} type="button" onClick={() => setByTeam(v)} aria-pressed={byTeam === v} className={chip(byTeam === v)}>
                {t(v ? "dbMpByTeam" : "dbMpByStatus")}
              </button>
            ))}
          </span>
        </div>
        <Suspense fallback={<div className="h-[460px] animate-pulse rounded-tile bg-paper-3 max-sm:h-[360px]" />}>
          <DashMapCanvas m={m} show={show} byTeam={byTeam} teams={teams} fitKey={fitKey} canOpenMeters={ROLES[me.role].menu.includes("meters")} />
        </Suspense>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-muted">
          {byTeam
            ? teams.map((tm, i) => <span key={tm} className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: teamColor(i) }} /><bdi>{tm}</bdi></span>)
            : POINT_CATS.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLOR[k] }} />{t(`dbMpC_${k}`)}</span>)}
          <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full border-[1.5px] bg-paper" style={{ borderColor: MAP_COLORS.link }} />{t("dbMpLegTr")}</span>
          <span className="ms-auto inline-flex items-center gap-1.5">{t("dbMpLegSq")}<span className="inline-flex" dir="ltr">{RAMP.map((x) => <i key={x} className="inline-block h-2.5 w-4" style={{ background: x }} />)}</span></span>
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title={t("dbMpNearT")}>
          {!used.length ? <p className="m-0 text-[13px] text-muted">{t("dbEmpty")}</p> : (
            <Table head={[t("dbMpTrName"), t("dbMpFeeder"), t("dbMpAround"), t("dbCInstalled"), t("dbMpShare")]}
              rows={trs.map((x) => [<bdi key="n">{x[1]}</bdi>, <bdi key="f">{x[2] ?? "—"}</bdi>, x[5] == null ? "—" : n(x[5]), n(x[6]), x[5] ? pct(x[6], x[5]) : "—"])} />
          )}
          {used.length > TRS && !allTrs && <button type="button" onClick={() => setAllTrs(true)} className="mt-2 text-[12.5px] font-semibold text-navy underline">{fill(t("dbShowAll"), { n: used.length })}</button>}
          <p className="mb-0 mt-2 text-[11.5px] text-muted">{t("dbMpNearNote")}</p>
        </Panel>
        <Panel title={t("dbMpGq")}>
          <Bars rows={[{ label: t("dbMpGood"), n: Math.max(0, good) }, { label: t("dbMpWeakRow"), n: c.weak_gps }, { label: t("dbMpOut"), n: c.outside }]} cls="bg-ok" />
          <p className="mb-0 mt-2 text-[11.5px] text-muted">{t("dbMpGqNote")}</p>
        </Panel>
      </div>
    </div>
  );
}
