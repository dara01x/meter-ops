import { TICKET_STATUSES, type Priority, type Ticket, type TicketStatus } from "@/data/tickets";

// The Tickets page's pure logic: filters, counts and search (tests in ticketsModel.test.ts).

/** engineer: "all", "none" (not assigned) or an engineer's id. */
export type TicketFilters = { status: TicketStatus | "all"; engineer: string; priority: Priority | "all"; team: string; q: string };
export const NO_TICKET_FILTERS: TicketFilters = { status: "all", engineer: "all", priority: "all", team: "all", q: "" };

/** The statuses that phase 25 can reach; the others are shown dashed until phase 26. */
export const LIVE_STATUSES: TicketStatus[] = ["open", "assigned"];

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
