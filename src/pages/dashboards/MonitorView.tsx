import { useLanguage } from "@/i18n/LanguageContext";
import type { DashMonitor, DashWaitStep } from "@/data/dash";
import { Bars, Columns, Kpi, Panel, Steps, Table } from "./dashBits";
import { buckets, dayList, dur, pct, pct1, sumBy } from "./dashModel";

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
const n = (x: number) => x.toLocaleString("en");
const STEPS = ["review", "to_file", "to_reg", "to_comm"] as const;
const WAIT: DashWaitStep[] = ["review", "to_send", "to_reg", "to_comm"];
const AGE_CLS = ["text-ok", "text-[#8a5f13]", "text-warn", "font-semibold text-bad"];

// Meter monitoring (phase 29): the period's meters from accepted to communicating, how long each step took, what
// waits at each step now, communication at the end of each day, by feeder, and HEXING's refusal reasons.
export function MonitorView({ v }: { v: DashMonitor }) {
  const { t } = useLanguage();
  const c = v.cards;

  const days = dayList(v.from, v.to);
  const comm = new Map(v.comm_daily.map((d) => [d.day, d.comm])), not = new Map(v.comm_daily.map((d) => [d.day, d.not_comm]));
  const cols = buckets(days).map((b) => ({
    label: b.label, title: b.from === b.to ? b.from : `${b.from} – ${b.to}`,
    segs: [{ v: sumBy(b, comm), cls: "bg-gold" }, { v: sumBy(b, not), cls: "bg-[#d98b7d]" }],
  }));
  const anyCheck = v.comm_daily.some((d) => d.comm + d.not_comm > 0);
  const steps = STEPS.map((s) => {
    const x = v.steps.find((y) => y.step === s);
    return { label: t(`dbMoSt_${s}`), n: x?.n ?? 0, avg: x?.avg_h ?? null, p90: x?.p90_h ?? null, avgText: dur(t, x?.avg_h), p90Text: dur(t, x?.p90_h) };
  });
  const cell = (x: number, i: number) => (x ? <span className={AGE_CLS[i]}>{n(x)}</span> : "0");
  const wait = WAIT.map((s) => {
    const x = v.waiting.find((y) => y.step === s) ?? { b0: 0, b1: 0, b2: 0, b3: 0, n: 0 };
    return [t(`dbMoW_${s}`), cell(x.b0, 0), cell(x.b1, 1), cell(x.b2, 2), cell(x.b3, 3), <b key="n">{n(x.n)}</b>];
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi value={n(c.accepted)} label={t("dbCAccepted")} />
        <Kpi value={n(c.registered)} label={t("dbCRegistered")} sub={pct1(c.registered, c.accepted)} tone="text-[#1d5a9c]" />
        <Kpi value={n(c.communicating)} label={t("dbCComm")} sub={c.registered ? fill(t("dbMoCommSub"), { p: pct(c.communicating, c.registered) }) : ""} tone="text-ok" />
        <Kpi value={n(c.not_communicating)} label={t("dbFNotComm")} tone={c.not_communicating ? "text-bad" : "text-ink"} />
        <Kpi value={n(c.outdated)} label={t("dbAtt_outdated")} sub={fill(t("dbMoOutSub"), { n: c.outdated_days })} tone={c.outdated ? "text-warn" : "text-ink"} />
        <Kpi value={dur(t, c.acc_to_reg_h)} label={t("dbMoAccReg")} sub={c.acc_to_reg_h != null ? t("dbMoAvg") : ""} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={t("dbMoCommT")} note={t("dbMoCommS")}>
          {anyCheck && cols.length ? <Columns cols={cols} legend={[{ cls: "bg-gold", text: t("dbCComm") }, { cls: "bg-[#d98b7d]", text: t("dbFNotComm") }]} />
            : <p className="m-0 text-[13px] text-muted">{t("dbMoNoChecks")}</p>}
        </Panel>
        <Panel title={t("dbMoStT")} note={t("dbMoStS")}>
          <Steps rows={steps} upTo={t("dbMoUpTo")} none={t("dbMoNoData")} />
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title={t("dbMoWT")}>
          <Table head={[t("dbMoStep"), t("dbMoB0"), t("dbMoB1"), t("dbMoB2"), t("dbMoB3"), t("dbTmTotal")]} rows={wait} />
          <p className="mb-0 mt-2 text-[11.5px] text-muted">{t("dbMoWNote")}</p>
        </Panel>
        <Panel title={t("dbMoNcT")}>
          {!v.feeders.length ? <p className="m-0 text-[13px] text-muted">{t("dbMoNcNone")}</p> : (
            <Table head={[t("dbFdName"), t("dbMoReg"), t("dbMoNot"), t("dbMpShare"), t("dbMoOld")]}
              rows={v.feeders.map((x) => [<bdi key="f">{x.feeder}</bdi>, n(x.registered), n(x.not_comm), pct(x.not_comm, x.registered), n(x.outdated)])} />
          )}
          <h4 className="mb-2 mt-4 text-[13.5px] font-semibold">{t("dbMoHrT")}</h4>
          {!v.refusals.length ? <p className="m-0 text-[13px] text-muted">{t("dbMoHrNone")}</p>
            : <Bars rows={v.refusals.map((r) => ({ label: <bdi>{r.reason}</bdi>, n: r.n }))} />}
        </Panel>
      </div>
    </div>
  );
}
