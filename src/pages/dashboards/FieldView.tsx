import { useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import type { DashField } from "@/data/dash";
import { Columns, Kpi, Panel, Table } from "./dashBits";
import { buckets, dayList, hhmm, pct, pct1, reasonKey, sumBy } from "./dashModel";

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
const n = (x: number) => x.toLocaleString("en");
const TECHS = 8;
const TEAM_CLS = ["bg-navy", "bg-gold", "bg-[#1d5a9c]", "bg-ok", "bg-[#6a3fa0]", "bg-[#d98b7d]", "bg-navy-200", "bg-[#8a5f13]"];

// The field operations dashboard (phase 28): each team and technician from the installation records (the mini form's
// included). Working hours are the first and last installation of each team each day; targets come from Tasks.
export function FieldView({ f }: { f: DashField }) {
  const { t } = useLanguage();
  const [allTechs, setAllTechs] = useState(false);
  const a = f.all;
  const perDay = (x: { installed: number; days: number }) => (x.days ? (Math.round((x.installed / x.days) * 10) / 10).toFixed(1) : "—");
  const ret = (x: { returned: number; installed: number }) => <bdi dir="ltr">{x.returned} ({pct1(x.returned, x.installed)})</bdi>;
  const hours = (x: { first_avg: number | null; last_avg: number | null }) => <bdi dir="ltr">{hhmm(x.first_avg)} – {hhmm(x.last_avg)}</bdi>;
  const gap = (g: number | null) => (g == null ? "—" : fill(t("dbMin"), { n: g }));
  const target = (x: { done: number | null; target: number | null }) => (x.target ? <bdi dir="ltr">{n(x.done ?? 0)} / {n(x.target)} ({pct(x.done ?? 0, x.target)})</bdi> : "—");
  const hasTarget = !!a.target;

  const teams = f.teams.map((x) => x.team);
  const days = dayList(f.from, f.to);
  const per = teams.map((tm) => new Map(f.team_days.filter((d) => d.team === tm).map((d) => [d.day, d.n])));
  const cols = buckets(days).map((b) => ({
    label: b.label, title: `${b.from === b.to ? b.from : `${b.from} – ${b.to}`}`,
    segs: per.map((m, i) => ({ v: sumBy(b, m), cls: TEAM_CLS[i % TEAM_CLS.length] })),
  }));
  const maxR = Math.max(1, ...f.reasons.map((r) => r.n));
  const techs = allTechs ? f.techs : f.techs.slice(0, TECHS);

  const head = [t("dbTmTeam"), t("dbCInstalled"), t("dbTmPerDay"), t("dbFdAcc"), t("dbTmReturned"), t("dbCWaiting"), t("dbTmTechs"), t("dbTmFirstLast"), t("dbTmGap"), ...(hasTarget ? [t("dbTmTarget")] : [])];
  const row = (x: DashField["teams"][number] | (DashField["all"] & { team: string })) => [
    <bdi key="t">{x.team}</bdi>, n(x.installed), perDay(x), n(x.accepted), ret(x), n(x.waiting), n(x.techs), hours(x), gap(x.gap), ...(hasTarget ? [target(x)] : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi value={n(a.installed)} label={t("dbKInst")} sub={hasTarget ? fill(t("dbTargetPct"), { p: pct(a.done ?? 0, a.target!) }) : ""} />
        <Kpi value={perDay(a)} label={t("dbKPerDay")} sub={fill(t("dbKDays"), { n: a.days })} />
        <Kpi value={pct1(a.returned, a.installed)} label={t("dbKRet")} sub={fill(t("dbKRetSub"), { a: a.returned, b: a.installed })} tone={a.returned ? "text-bad" : "text-ink"} />
        <Kpi value={n(a.techs)} label={t("dbKTechs")} />
        <Kpi value={n(a.teams)} label={t("dbKTeams")} />
        <Kpi value={hours(a)} label={t("dbKHours")} sub={t("dbKHoursSub")} />
      </div>

      <Panel title={t("dbTmT")}>
        {!f.teams.length ? <p className="m-0 text-[13px] text-muted">{t("dbEmpty")}</p>
          : <Table head={head} rows={f.teams.map(row)} total={f.teams.length > 1 ? row({ ...a, team: t("dbTmTotal") }) : undefined} />}
        {!hasTarget && <p className="mb-0 mt-2 text-[11.5px] text-muted">{t("dbNoTarget")}</p>}
      </Panel>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title={t("dbTdT")} note={days.length > 45 ? t("dbWeekly") : undefined}>
          {cols.length && teams.length ? <Columns cols={cols} legend={teams.map((tm, i) => ({ cls: TEAM_CLS[i % TEAM_CLS.length], text: tm }))} />
            : <p className="m-0 text-[13px] text-muted">{t("dbEmpty")}</p>}
        </Panel>
        <Panel title={t("dbRrT")}>
          {!f.reasons.length ? <p className="m-0 text-[13px] text-muted">{t("dbRrNone")}</p> : (
            <div className="flex flex-col gap-2">
              {f.reasons.map((r) => (
                <div key={r.reason} className="grid grid-cols-[minmax(0,1fr)_110px_28px] items-center gap-2 text-[12.5px]">
                  <span className="truncate">{t(reasonKey(r.reason))}</span>
                  <span className="flex h-2.5"><i className="block h-full rounded-full bg-[#d98b7d]" style={{ width: `${(r.n / maxR) * 100}%` }} /></span>
                  <b className="text-end tabular-nums">{r.n}</b>
                </div>
              ))}
            </div>
          )}
          <h4 className="mb-2 mt-4 text-[13.5px] font-semibold">{t("dbTcT")}</h4>
          {!f.techs.length ? <p className="m-0 text-[13px] text-muted">{t("dbEmpty")}</p> : (
            <Table head={[t("dbTcName"), t("dbTmTeam"), t("dbCInstalled"), t("dbTmReturned")]}
              rows={techs.map((x) => [<bdi key="n">{x.technician}</bdi>, <bdi key="t">{x.team}</bdi>, n(x.installed), n(x.returned)])} />
          )}
          {f.techs.length > TECHS && !allTechs && <button type="button" onClick={() => setAllTechs(true)} className="mt-2 text-[12.5px] font-semibold text-navy underline">{fill(t("dbShowAll"), { n: f.techs.length })}</button>}
          <p className="mb-0 mt-2 text-[11.5px] text-muted">{t("dbTcNote")}</p>
        </Panel>
      </div>
    </div>
  );
}
