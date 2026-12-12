import { TICKET_STATUSES, type Priority, type Ticket, type TicketStatus } from "@/data/tickets";

// The Tickets page's pure logic: filters, counts and search (tests in ticketsModel.test.ts).

/** engineer: "all", "none" (not assigned) or an engineer's id. */
export type TicketFilters = { status: TicketStatus | "all"; engineer: string; priority: Priority | "all"; team: string; q: string };
export const NO_TICKET_FILTERS: TicketFilters = { status: "all", engineer: "all", priority: "all", team: "all", q: "" };

/** Arabic and Kurdish digits to Latin, lower case, no extra spaces. */
const fold = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
  .toLowerCase().replace(/\s+/g, " ").trim();

function matches(r: Ticket, f: TicketFilters, skipStatus: boolean): boolean {
  if (!skipStatus && f.status !== "all" && r.status !== f.status) return false;
  if (f.engineer === "none" ? r.engineer_id !== null : f.engineer !== "all" && r.engineer_id !== f.engineer) return false;
  if (f.priority !== "all" && r.priority !== f.priority) return false;
  if (f.team !== "all" && r.team !== f.team) return false;
  const q = fold(f.q);
  if (q) {
    const hay = fold([r.code, r.task_id, r.customer_name, r.customer_account, r.new_serial, r.engineer_name, r.area].filter(Boolean).join(" "));
    if (!q.split(" ").every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** The tickets shown, in the database's order (not closed, urgent, oldest). */
export const ticketsShown = (rows: Ticket[], f: TicketFilters) => rows.filter((r) => matches(r, f, false));

/** How many in each status with the other filters applied, and all. */
export function ticketCounts(rows: Ticket[], f: TicketFilters): Record<TicketStatus | "all", number> {
  const out = { all: 0 } as Record<TicketStatus | "all", number>;
  for (const s of TICKET_STATUSES) out[s] = 0;
  for (const r of rows) if (matches(r, f, true)) { out.all += 1; out[r.status] += 1; }
  return out;
}

/** An engineer's own tickets: not closed, urgent first, then the oldest assignment. */
export const myTickets = (rows: Ticket[], me: string) => rows.filter((r) => r.engineer_id === me && r.status !== "closed")
  .sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "urgent" ? -1 : 1) || Date.parse(a.assigned_at ?? a.opened_at) - Date.parse(b.assigned_at ?? b.opened_at));

/** The ticket not closed of each meter, by installation id (one per meter). */
export function openTicketByMeter(rows: Ticket[]): Map<string, Ticket> {
  const m = new Map<string, Ticket>();
  for (const r of rows) if (r.status !== "closed") m.set(r.installation_id, r);
  return m;
}

/** A length of time in words, the two largest parts: "1 hour, 20 minutes" / "ساعة واحدة و20 دقيقة" (Western digits). */
export function span(ms: number, lang: "ar" | "en"): string {
  const min = Math.max(0, Math.round(ms / 60000));
  const parts: [number, "day" | "hour" | "minute"][] = [[Math.floor(min / 1440), "day"], [Math.floor((min % 1440) / 60), "hour"], [min % 60, "minute"]];
  const loc = lang === "ar" ? "ar-u-nu-latn" : "en";
  const used = parts.filter(([n]) => n > 0).slice(0, 2);
  if (!used.length) used.push([0, "minute"]);
  const words = used.map(([n, u]) => {
    try { return new Intl.NumberFormat(loc, { style: "unit", unit: u, unitDisplay: "long" }).format(n); } catch { return `${n} ${u}`; }
  });
  return words.join(lang === "ar" ? " و" : ", ");
}

/** The ticket's times: how long until work started, how long the repair took, and the whole time (so far, or until closed). */
export function ticketTimes(k: Pick<Ticket, "assigned_at" | "started_at" | "repaired_at" | "opened_at" | "closed_at">, now = Date.now()) {
  const d = (a: string | null, b: string | null) => (a && b ? Date.parse(b) - Date.parse(a) : null);
  return { toStart: d(k.assigned_at, k.started_at), repair: d(k.started_at, k.repaired_at), whole: k.closed_at ? d(k.opened_at, k.closed_at)! : now - Date.parse(k.opened_at) };
}
