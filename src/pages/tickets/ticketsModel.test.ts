import { describe, expect, it } from "vitest";
import type { Ticket } from "@/data/tickets";
import { myTickets, NO_TICKET_FILTERS, openTicketByMeter, ticketCounts, ticketsShown } from "./ticketsModel";

const tk = (o: Partial<Ticket>): Ticket => ({
  id: "t", code: "TK-0001", installation_id: "i1", task_id: "INS-0001", customer_name: "Zainab Ali", customer_account: "330100000001",
  new_serial: "14566800001", team: "Team 01", feeder: null, area: "Al-Katoon", latitude: null, longitude: null, issue_id: 1,
  issue_reason: "no_comm", issue_note: null, priority: "normal", need: null, status: "open", engineer_id: null, engineer_name: null,
  assigned_at: null, opened_by: null, opened_at: "2026-12-12T08:00:00Z", closed_at: null, updated_at: null, ...o,
});

const rows = [
  tk({ id: "a", code: "TK-0001", status: "open", priority: "urgent", team: "Team 01" }),
  tk({ id: "b", code: "TK-0002", installation_id: "i2", status: "assigned", engineer_id: "e1", engineer_name: "Ali Hussein", assigned_at: "2026-12-12T09:00:00Z", team: "Team 02" }),
  tk({ id: "c", code: "TK-0003", installation_id: "i3", status: "assigned", engineer_id: "e1", engineer_name: "Ali Hussein", priority: "urgent", assigned_at: "2026-12-12T10:00:00Z", customer_name: "مصطفى جاسم" }),
  tk({ id: "d", code: "TK-0004", installation_id: "i1", status: "closed", engineer_id: "e2", engineer_name: "Karrar Abbas" }),
];

describe("tickets list", () => {
  it("filters by status, engineer, not assigned, priority and team", () => {
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, status: "assigned" }).map((r) => r.id)).toEqual(["b", "c"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, engineer: "e1" }).map((r) => r.id)).toEqual(["b", "c"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, engineer: "none" }).map((r) => r.id)).toEqual(["a"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, priority: "urgent" }).map((r) => r.id)).toEqual(["a", "c"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, team: "Team 02" }).map((r) => r.id)).toEqual(["b"]);
  });
  it("searches code, INS, name, meter number and engineer, with Arabic digits", () => {
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, q: "tk-0003" }).map((r) => r.id)).toEqual(["c"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, q: "مصطفى" }).map((r) => r.id)).toEqual(["c"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, q: "karrar" }).map((r) => r.id)).toEqual(["d"]);
    expect(ticketsShown(rows, { ...NO_TICKET_FILTERS, q: "١٤٥٦٦٨٠٠٠٠١" }).length).toBe(4);
  });
  it("counts each status with the other filters, ignoring the status filter", () => {
    const c = ticketCounts(rows, { ...NO_TICKET_FILTERS, status: "open", engineer: "e1" });
    expect(c.all).toBe(2); expect(c.assigned).toBe(2); expect(c.open).toBe(0); expect(c.in_progress).toBe(0);
    expect(ticketCounts(rows, NO_TICKET_FILTERS).closed).toBe(1);
  });
  it("an engineer's tickets: not closed, urgent first, then the oldest assignment", () => {
    expect(myTickets(rows, "e1").map((r) => r.id)).toEqual(["c", "b"]);
    expect(myTickets(rows, "e2")).toEqual([]);
  });
  it("one ticket not closed per meter", () => {
    const m = openTicketByMeter(rows);
    expect(m.get("i1")?.id).toBe("a"); expect(m.size).toBe(3);
  });
});
