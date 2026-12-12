import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import type { DashTech } from "@/data/dash";
import { ago } from "@/pages/meters/metersModel";
import { Bars, Kpi, Pairs, Panel, Steps, Table } from "./dashBits";
import { buckets, dayList, dur, sumBy } from "./dashModel";

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
const n = (x: number) => x.toLocaleString("en");
const STAGES = ["start", "work", "check"] as const;

// Technical work (phase 29): tickets opened and closed in the period, the time of each stage, each engineer, the reasons
// of the technical issues, and the tickets open now.
export function TechView({ k }: { k: DashTech }) {
  const { t, lang } = useLanguage();
  const c = k.cards;
  const nothing = !c.opened && !c.open_now && !k.engineers.length;

  const days = dayList(k.from, k.to);
  const op = new Map(k.daily.map((d) => [d.day, d.opened])), cl = new Map(k.daily.map((d) => [d.day, d.closed]));
  const cols = buckets(days).map((b) => ({ label: b.label, title: b.from === b.to ? b.from : `${b.from} – ${b.to}`, a: sumBy(b, op), b: sumBy(b, cl) }));
  const stages = STAGES.map((s) => {
    const x = k.stages.find((y) => y.stage === s);
    return { label: t(`dbTkSt_${s}`), n: x?.n ?? 0, avg: x?.avg_h ?? null, p90: x?.p90_h ?? null, avgText: dur(t, x?.avg_h), p90Text: dur(t, x?.p90_h) };
  });
  const urgent = <span className="ms-1.5 inline-block rounded-full bg-[#fbe9e3] px-2 text-[11px] font-semibold text-bad">{t("tcPr_urgent")}</span>;

  return (
    <div className="flex flex-col gap-3">
      {nothing && <p className="m-0 rounded-card border border-line bg-paper-2 p-3 text-[13px] text-muted">{t("dbTkNone")}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi value={n(c.opened)} label={t("dbTkOpened")} />
        <Kpi value={n(c.closed)} label={t("dbTkClosed")} tone={c.closed ? "text-ok" : "text-ink"} />
        <Kpi value={n(c.open_now)} label={t("dbTkOpenNow")} sub={c.urgent_now ? fill(t("dbUrgentN"), { n: c.urgent_now }) : ""} subTone="text-bad" tone={c.open_now ? "text-[#8a5f13]" : "text-ink"} />
        <Kpi value={dur(t, c.fix_avg_h)} label={t("dbTkFix")} sub={c.fix_avg_h != null ? t("dbTkFixSub") : ""} />
        <Kpi value={n(c.sent_back)} label={t("dbTkBack")} sub={t("dbTkBackSub")} tone={c.sent_back ? "text-bad" : "text-ink"} />
        <Kpi value={n(c.reopened)} label={t("dbTkReopen")} tone={c.reopened ? "text-warn" : "text-ink"} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={t("dbTkDailyT")}>
          {cols.length ? <Pairs cols={cols} legend={[{ cls: "bg-[#6a3fa0]", text: t("dbTkLegOpen") }, { cls: "bg-ok", text: t("dbTkLegClose") }]} />
            : <p className="m-0 text-[13px] text-muted">{t("dbTkNone")}</p>}
        </Panel>
        <Panel title={t("dbTkStT")} note={t("dbTkStS")}>
          <Steps rows={stages} upTo={t("dbMoUpTo")} none={t("dbMoNoData")} />
          <h4 className="mb-2 mt-4 text-[13.5px] font-semibold">{t("dbTkIsT")}</h4>
          {!k.reasons.length ? <p className="m-0 text-[13px] text-muted">{t("dbTkNoIss")}</p>
            : <Bars cls="bg-[#6a3fa0]" rows={k.reasons.map((r) => ({ label: t(`mtR_${r.reason}` as StringKey), n: r.n }))} />}
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={t("dbTkEnT")}>
          {!k.engineers.length ? <p className="m-0 text-[13px] text-muted">{t("dbTkNoEng")}</p> : (
            <Table head={[t("dbTkEng"), t("dbTkAssigned"), t("dbTkClosed"), t("dbTkOpen"), t("dbTkFix"), t("dbTkBackCol")]}
              rows={k.engineers.map((x) => [<bdi key="e">{x.engineer ?? "—"}</bdi>, n(x.assigned), n(x.closed), n(x.open), dur(t, x.fix_avg_h), n(x.sent_back)])} />
          )}
        </Panel>
        <Panel title={t("dbTkOpenT")}>
          {!k.open.length ? <p className="m-0 text-[13px] text-muted">{t("dbTkNoOpen")}</p> : (
            <Table head={[t("dbTkTicket"), t("dbTkMeter"), t("dbTkEng"), t("dbTkStatus"), t("dbTkSince")]}
              rows={k.open.map((x) => [<span key="c" className="whitespace-nowrap"><bdi>{x.code}</bdi>{x.priority === "urgent" && urgent}</span>,
                <bdi key="m">{x.task_id ?? x.new_serial ?? "—"}</bdi>, <bdi key="e">{x.engineer ?? "—"}</bdi>, t(`tcSt_${x.status}` as StringKey), ago(x.opened_at, lang)])} />
          )}
        </Panel>
      </div>
    </div>
  );
}
