import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { ROLES } from "@/app/roles";
import { PAGES, type PageKey } from "@/app/pages";
import { useLanguage } from "@/i18n/LanguageContext";
import type { DashAttentionKind, DashOverview } from "@/data/dash";
import { ago } from "@/pages/meters/metersModel";
import { Columns, Kpi, Panel, Table } from "./dashBits";
import { ATT_ORDER, ATT_PAGE, attentionCounts, buckets, dayList, pct, sumBy } from "./dashModel";

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
const n = (x: number) => x.toLocaleString("en");
const FEEDERS = 8;

// The overview dashboard (phase 28): the cards, the meter journey, daily installations, what needs attention, the
// network progress and the figures by feeder. Statuses are the state now of the period's meters.
export function Overview({ o }: { o: DashOverview }) {
  const { t, lang } = useLanguage();
  const me = usePerson();
  const [allFeeders, setAllFeeders] = useState(false);
  const c = o.cards;

  const journey: [string, number, string][] = [
    [t("dbCInstalled"), c.installed, "bg-navy"], [t("dbCAccepted"), c.accepted, "bg-ok"], [t("dbFSent"), c.sent_hexing, "bg-[#6a3fa0]"],
    [t("dbCRegistered"), c.registered, "bg-[#1d5a9c]"], [t("dbCComm"), c.communicating, "bg-gold"],
  ];
  const days = dayList(o.from, o.to);
  const inst = new Map(o.daily.map((d) => [d.day, d.installed])), acc = new Map(o.daily.map((d) => [d.day, d.accepted]));
  const bs = buckets(days);
  const cols = bs.map((b) => {
    const a = sumBy(b, acc), i = sumBy(b, inst);
    return { label: b.label, title: `${b.from === b.to ? b.from : `${b.from} – ${b.to}`}: ${i}`, segs: [{ v: a, cls: "bg-navy" }, { v: i - a, cls: "bg-navy-200" }] };
  });
  const att = attentionCounts(o.attention);
  const TONE: Record<DashAttentionKind, string> = {
    waiting_old: "bg-[#fbf1de] text-[#8a5f13]", refused: "bg-[#fbe9e3] text-bad", not_comm: "bg-[#fbe9e3] text-bad", outdated: "bg-[#fff1d6] text-warn",
    ticket: "bg-[#efe8f8] text-[#6a3fa0]", ticket_urgent: "bg-[#fbe9e3] text-bad", damaged: "bg-[#fbe9e3] text-bad",
  };
  const canOpen = (k: DashAttentionKind) => ROLES[me.role].menu.includes(ATT_PAGE[k] as PageKey);
  const shownAtt = ATT_ORDER.filter((k) => att[k] > 0);
  const share = c.customers ? Math.min(100, (c.installed_all / c.customers) * 100) : 0;
  const feeders = allFeeders ? o.feeders : o.feeders.slice(0, FEEDERS);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi value={n(c.installed)} label={t("dbCInstalled")} sub={c.previous != null ? fill(t("dbPrev"), { n: n(c.previous) }) : ""} />
        <Kpi value={n(c.accepted)} label={t("dbCAccepted")} sub={pct(c.accepted, c.installed)} tone="text-ok" />
        <Kpi value={n(c.waiting)} label={t("dbCWaiting")} sub={c.waiting_oldest ? fill(t("dbOldest"), { a: ago(c.waiting_oldest, lang) }) : ""} tone="text-[#8a5f13]" />
        <Kpi value={n(c.registered)} label={t("dbCRegistered")} sub={pct(c.registered, c.installed)} tone="text-[#1d5a9c]" />
        <Kpi value={n(c.communicating)} label={t("dbCComm")} sub={pct(c.communicating, c.installed)} tone="text-ok" />
        <Kpi value={n(c.issues_open)} label={t("dbCIssues")} sub={c.tickets_open ? fill(t("dbTickets"), { n: c.tickets_open }) : ""} tone={c.issues_open ? "text-bad" : "text-ink"} />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title={t("dbFunT")} note={t("dbFunS")}>
          <div className="flex flex-col gap-2">
            {journey.map(([label, v, cls]) => (
              <div key={label} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_88px] items-center gap-2.5 text-[12.5px]">
                <span className="truncate">{label}</span>
                <span className="flex h-5 overflow-hidden rounded-md bg-paper-3"><i className={`block h-full rounded-md ${cls}`} style={{ width: `${c.installed ? (v / c.installed) * 100 : 0}%` }} /></span>
                <span className="text-end font-semibold tabular-nums">{n(v)} <small className="font-normal text-muted">{pct(v, c.installed)}</small></span>
              </div>
            ))}
          </div>
          {(c.refused > 0 || c.returned_now > 0) && (
            <p className="mb-0 mt-2.5 text-[12px] text-muted">
              {c.returned_now > 0 && <>{t("dbCReturnedNow")}: <b className="text-ink">{c.returned_now}</b></>}
              {c.returned_now > 0 && c.refused > 0 && " · "}
              {c.refused > 0 && <>{t("dbFRefused")}: <b className="text-bad">{c.refused}</b></>}
            </p>
          )}
        </Panel>
        <Panel title={<><Icon name="alert" className="h-4 w-4 text-warn" />{t("dbAttT")}</>}>
          {!shownAtt.length ? <p className="m-0 text-[13px] text-muted">{t("dbAttNone")}</p> : (
            <ul className="m-0 flex list-none flex-col p-0">
              {shownAtt.map((k) => {
                const row = (
                  <>
                    <b className={`min-w-[34px] rounded-full px-2 py-0.5 text-center text-[12px] tabular-nums ${TONE[k]}`}>{att[k]}</b>
                    <span className="min-w-0 flex-1">{t(`dbAtt_${k}`)}{k === "ticket" && att.ticket_urgent > 0 && <> · <span className="text-bad">{fill(t("dbUrgentN"), { n: att.ticket_urgent })}</span></>}</span>
                    {canOpen(k) && <span className="text-[11.5px] font-semibold text-navy">{PAGES[ATT_PAGE[k] as PageKey][lang][0]} ›</span>}
                  </>
                );
                return (
                  <li key={k} className="border-b border-line last:border-b-0">
                    {canOpen(k) ? <Link to={`/${ATT_PAGE[k]}`} className="flex items-center gap-2 py-2 text-[12.5px] hover:bg-paper-2">{row}</Link>
                      : <div className="flex items-center gap-2 py-2 text-[12.5px]">{row}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title={t("dbDayT")} note={days.length > 45 ? t("dbWeekly") : undefined}>
          {cols.length ? <Columns cols={cols} legend={[{ cls: "bg-navy-200", text: t("dbLegInst") }, { cls: "bg-navy", text: t("dbLegAcc") }]} />
            : <p className="m-0 text-[13px] text-muted">{t("dbEmpty")}</p>}
        </Panel>
        <Panel title={t("dbNetT")}>
          <b className="block text-[15px]">{fill(t("dbNet"), { a: n(c.installed_all), b: n(c.customers) })}</b>
          <div className="my-2 h-2.5 overflow-hidden rounded-full bg-paper-3"><i className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(share, c.installed_all ? 0.8 : 0)}%` }} /></div>
          <small className="text-[11.5px] text-muted">{share.toFixed(1)}%</small>
          <h4 className="mb-2 mt-4 text-[13.5px] font-semibold">{t("dbFdT")}</h4>
          {!o.feeders.length ? <p className="m-0 text-[13px] text-muted">{t("dbEmpty")}</p> : (
            <Table head={[t("dbFdName"), t("dbCInstalled"), t("dbFdAcc"), t("dbFdReg"), t("dbFdComm")]}
              rows={feeders.map((x) => [<bdi key="f">{x.feeder}</bdi>, n(x.installed), n(x.accepted), n(x.registered), n(x.communicating)])} />
          )}
          {o.feeders.length > FEEDERS && !allFeeders && <button type="button" onClick={() => setAllFeeders(true)} className="mt-2 text-[12.5px] font-semibold text-navy underline">{fill(t("dbShowAll"), { n: o.feeders.length })}</button>}
          <p className="mb-0 mt-2 text-[11.5px] text-muted">{t("dbFdNote")}</p>
        </Panel>
      </div>
    </div>
  );
}
