import type { DashAttention, DashAttentionKind, DashField, DashMap, DashMonitor, DashOverview, DashPoint, DashTech } from "@/data/dash";
import type { StringKey } from "@/i18n/strings";
import type { Cell, Sheet } from "@/lib/xlsx";
import { iraqDay } from "@/lib/dates";

// Pure helpers for the dashboards (phase 28): the period, number formats, chart buckets and the Excel workbook.

export type Period = "today" | "7" | "30" | "all" | "custom";
export const PERIODS: Period[] = ["today", "7", "30", "all", "custom"];

/** The dates sent to the database (Iraq days, both ends included; null = open). */
export function periodRange(p: Period, custom: { from: string; to: string }, now = new Date()): { from: string | null; to: string | null } {
  switch (p) {
    case "today": return { from: iraqDay(0, now), to: iraqDay(0, now) };
    case "7": return { from: iraqDay(-6, now), to: iraqDay(0, now) };
    case "30": return { from: iraqDay(-29, now), to: iraqDay(0, now) };
    case "all": return { from: null, to: null };
    default: {
      const a = custom.from || null, b = custom.to || null;
      return a && b && a > b ? { from: b, to: a } : { from: a, to: b };
    }
  }
}

/** Minutes of the day → "08:50". */
export const hhmm = (m: number | null | undefined) =>
  m == null ? "—" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;

/** a of b as a whole percent ("—" when b is 0). */
export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");
/** With one decimal, for small rates (2.3%). */
export const pct1 = (a: number, b: number) => (b > 0 ? `${(Math.round((a / b) * 1000) / 10).toFixed(1)}%` : "—");

/** "2026-12-08" → "08/12". */
export const dm = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/** Days in [from, to] (both included). */
export function dayList(from: string | null, to: string | null): string[] {
  if (!from || !to || from > to) return [];
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`), end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length < 4000) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

export type Bucket = { label: string; from: string; to: string; days: string[] };
/** Chart columns: one per day up to 45 days, else one per week (starting at the first day). */
export function buckets(days: string[]): Bucket[] {
  if (days.length <= 45) return days.map((d) => ({ label: dm(d), from: d, to: d, days: [d] }));
  const out: Bucket[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const part = days.slice(i, i + 7);
    out.push({ label: dm(part[0]), from: part[0], to: part[part.length - 1], days: part });
  }
  return out;
}

/** Sum of values per bucket from a day → number map. */
export const sumBy = (b: Bucket, m: Map<string, number>) => b.days.reduce((s, d) => s + (m.get(d) ?? 0), 0);

export const ATT_ORDER: DashAttentionKind[] = ["waiting_old", "refused", "not_comm", "outdated", "ticket", "damaged"];
/** Counts per kind; urgent tickets are counted with tickets (and apart). */
export function attentionCounts(list: DashAttention[]) {
  const c: Record<DashAttentionKind, number> = { waiting_old: 0, refused: 0, not_comm: 0, outdated: 0, ticket: 0, ticket_urgent: 0, damaged: 0 };
  for (const a of list) {
    c[a.kind]++;
    if (a.kind === "ticket_urgent") c.ticket++;
  }
  return c;
}

/** The page each list opens. */
export const ATT_PAGE: Record<DashAttentionKind, string> = {
  waiting_old: "review", refused: "hexing", not_comm: "meters", outdated: "meters", ticket: "tickets", ticket_urgent: "tickets", damaged: "stock",
};

const REASON: Record<string, StringKey> = {
  photo: "rvRPhoto", serial: "rvRSerial", customer: "rvRCustomer", reading: "rvRReading", far: "rvRFar", other: "rvROther", none: "dbNoReason",
};
export const reasonKey = (code: string): StringKey => REASON[code] ?? "rvROther";

type T = (k: StringKey) => string;

/** The workbook: one sheet per table, following the filters. Long numbers stay text. */
export function workbook(t: T, o: DashOverview, f: DashField, filters: { period: string; team: string }): Sheet[] {
  const c = o.cards;
  const summary: Cell[][] = [
    [t("dbXlWhat"), t("dbXlValue")],
    [t("dbPeriod"), filters.period], [t("dbTeam"), filters.team],
    [t("dbCInstalled"), c.installed], [t("dbCAccepted"), c.accepted], [t("dbCWaiting"), c.waiting], [t("dbCReturnedNow"), c.returned_now],
    [t("dbFSent"), c.sent_hexing], [t("dbCRegistered"), c.registered], [t("dbFRefused"), c.refused],
    [t("dbCComm"), c.communicating], [t("dbFNotComm"), c.not_communicating], [t("dbAtt_outdated"), c.outdated],
    [t("dbCIssues"), c.issues_open], [t("dbFTickets"), c.tickets_open],
    [t("dbNetT"), `${c.installed_all} / ${c.customers}`],
  ];
  const fd = new Map(f.team_days.map((x) => [`${x.team}|${x.day}`, x.n]));
  const teams = f.teams.map((x) => x.team);
  const daily: Cell[][] = [[t("dbDay"), t("dbCInstalled"), t("dbCAccepted"), ...teams],
    ...o.daily.map((d) => [d.day, d.installed, d.accepted, ...teams.map((tm) => fd.get(`${tm}|${d.day}`) ?? 0)])];
  const teamRows: Cell[][] = [[t("dbTmTeam"), t("dbCInstalled"), t("dbTmDays"), t("dbTmPerDay"), t("dbCAccepted"), t("dbTmReturned"), t("dbCWaiting"), t("dbTmTechs"), t("dbTmFirst"), t("dbTmLast"), t("dbTmGap"), t("dbTmTarget"), t("dbTmDone")],
    ...f.teams.map((x) => [x.team, x.installed, x.days, x.days ? Math.round((x.installed / x.days) * 10) / 10 : null, x.accepted, x.returned, x.waiting, x.techs, hhmm(x.first_avg), hhmm(x.last_avg), x.gap, x.target, x.done])];
  const techs: Cell[][] = [[t("dbTcName"), t("dbTmTeam"), t("dbCInstalled"), t("dbTmReturned")], ...f.techs.map((x) => [x.technician, x.team, x.installed, x.returned])];
  const feeders: Cell[][] = [[t("dbFdName"), t("dbCInstalled"), t("dbCAccepted"), t("dbCRegistered"), t("dbCComm")],
    ...o.feeders.map((x) => [x.feeder, x.installed, x.accepted, x.registered, x.communicating])];
  const reasons: Cell[][] = [[t("dbRrT"), t("dbXlCount")], ...f.reasons.map((x) => [t(reasonKey(x.reason)), x.n])];
  const att: Cell[][] = [[t("dbXlList"), t("dbColTask"), t("dbColSerial"), t("dbTmTeam")],
    ...o.attention.map((a) => [t(`dbAtt_${a.kind}`), a.task_id, a.new_serial, a.team])];
  return [
    { name: t("dbXlSummary"), rows: summary }, { name: t("dbXlDaily"), rows: daily }, { name: t("dbXlTeams"), rows: teamRows },
    { name: t("dbXlTechs"), rows: techs }, { name: t("dbXlFeeders"), rows: feeders }, { name: t("dbXlReturns"), rows: reasons },
    { name: t("dbAttT"), rows: att },
  ];
}

// ---- Phase 29: map, monitoring, technical work ----

/** Hours → a short duration: minutes under an hour, hours under two days, then days (one decimal). */
export function dur(t: T, h: number | null | undefined): string {
  if (h == null) return "—";
  const r1 = (x: number) => String(Math.round(x * 10) / 10);
  if (h < 1) return t("dbDurMin").replace("{n}", String(Math.max(1, Math.round(h * 60))));
  if (h < 48) return t("dbDurH").replace("{n}", r1(h));
  return t("dbDurD").replace("{n}", r1(h / 24));
}

export type PointCat = "inst" | "acc" | "reg" | "comm" | "issue";
export const POINT_CATS: PointCat[] = ["inst", "acc", "reg", "comm", "issue"];
/** Where a meter is now, for its colour: an open issue first, then communicating, registered, accepted, installed. */
export function pointCat(p: DashPoint): PointCat {
  if (p[10]) return "issue";
  if (p[9] === true) return "comm";
  if (p[8] === "registered") return "reg";
  if (p[7] === "approved") return "acc";
  return "inst";
}

/** Coverage colour steps (share of customers with a meter in a square). */
export const RAMP = ["#f7ecd6", "#efd3a0", "#e2b062", "#d49836", "#a8721f"];
export const rampStep = (share: number) => (share <= 0 ? -1 : share < 0.1 ? 0 : share < 0.25 ? 1 : share < 0.5 ? 2 : share < 0.75 ? 3 : 4);

/** Transformers that have meters, most meters first. */
export const usedTransformers = (m: DashMap) => m.transformers.filter((x) => x[6] > 0);

const hoursOf = (a: string | null | undefined, b: string | null | undefined) =>
  a && b ? Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 3_600_000) * 10) / 10 : null;
const ageDays = (since: string | null, now: number) => (since ? Math.floor((now - new Date(since).getTime()) / 86_400_000) : null);
const local = (ts: string | null | undefined) =>
  ts ? new Date(ts).toLocaleString("en-GB", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : null;

/** The sheets of phase 29, added to the workbook for the parts this person may read. */
export function workbook2(t: T, d: { m?: DashMap; v?: DashMonitor; k?: DashTech }, now = Date.now()): Sheet[] {
  const out: Sheet[] = [];
  if (d.m) {
    const m = d.m, tr = new Map(m.transformers.map((x) => [x[0], x]));
    out.push({ name: t("dbXlTrs"), rows: [[t("dbMpTrName"), t("dbMpFeeder"), t("dbMpAround"), t("dbCInstalled"), t("dbMpShare"), t("dbXlLat"), t("dbXlLon")],
      ...usedTransformers(m).map((x) => [x[1], x[2], x[5], x[6], x[5] ? pct(x[6], x[5]) : null, x[3], x[4]])] });
    out.push({ name: t("dbXlPos"), rows: [[t("dbColTask"), t("dbColSerial"), t("dbTmTeam"), t("dbXlLat"), t("dbXlLon"), t("dbXlAcc"), t("dbMpTrName"), t("dbMpFeeder"), t("dbXlDist"), t("dbXlStatus")],
      ...m.points.map((p) => { const x = p[11] != null ? tr.get(p[11]) : undefined;
        return [p[1], p[2], p[3], p[4], p[5], p[6], x?.[1] ?? null, x?.[2] ?? null, p[12], t(`dbMpC_${pointCat(p)}`)]; })] });
  }
  if (d.v) {
    const v = d.v;
    out.push({ name: t("dbXlSteps"), rows: [[t("dbMoStep"), t("dbXlN"), t("dbXlAvgH"), t("dbXlP90H")],
      ...v.steps.map((x) => [t(`dbMoSt_${x.step}`), x.n, x.avg_h, x.p90_h])] });
    out.push({ name: t("dbXlWait"), rows: [[t("dbMoStep"), t("dbColTask"), t("dbColSerial"), t("dbTmTeam"), t("dbXlSince"), t("dbXlDays")],
      ...v.waiting_list.map((x) => [t(`dbMoW_${x.step}`), x.task_id, x.new_serial, x.team, local(x.since), ageDays(x.since, now)])] });
    out.push({ name: t("dbXlComm"), rows: [[t("dbDay"), t("dbCComm"), t("dbFNotComm")], ...v.comm_daily.map((x) => [x.day, x.comm, x.not_comm]),
      [], [t("dbFdName"), t("dbMoReg"), t("dbMoNot"), t("dbMoOld")], ...v.feeders.map((x) => [x.feeder, x.registered, x.not_comm, x.outdated])] });
  }
  if (d.k) {
    const k = d.k;
    out.push({ name: t("dbXlTk"), rows: [[t("dbTkTicket"), t("dbColTask"), t("dbColSerial"), t("dbTmTeam"), t("dbTkEng"), t("dbXlStatus"), t("dbXlPriority"),
      t("dbXlOpenAt"), t("dbXlStartAt"), t("dbXlSentAt"), t("dbXlCloseAt"), t("dbXlFixH")],
      ...k.tickets.map((x) => [x.code, x.task_id, x.new_serial, x.team, x.engineer, t(`tcSt_${x.status}` as StringKey), t(`tcPr_${x.priority}` as StringKey),
        local(x.opened_at), local(x.started_at), local(x.sent_at), local(x.closed_at), hoursOf(x.opened_at, x.closed_at)]),
      [], [t("dbTkEng"), t("dbTkAssigned"), t("dbTkClosed"), t("dbTkOpen"), t("dbXlFixH"), t("dbTkBackCol")],
      ...k.engineers.map((x) => [x.engineer, x.assigned, x.closed, x.open, x.fix_avg_h, x.sent_back]),
      [], [t("dbTkIsT"), t("dbXlCount")], ...k.reasons.map((x) => [t(`mtR_${x.reason}` as StringKey), x.n])] });
  }
  return out;
}
