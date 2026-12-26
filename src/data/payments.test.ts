import { describe, expect, it } from "vitest";
import { cleanReason, matchAccounts, shownAccounts, type Account } from "./payments";

const a = (o: Partial<Account>): Account => ({
  id: "x", task_id: "INS-0001", customer_name: "Ali Hussein", customer_phone: null, new_serial: "14566877033", team: "Team 01", technician: null, payment_plan: 2,
  submitted_at: "2026-12-10T10:00:00Z", installed_on: "2026-12-10", paid: 1, left_to_pay: 1, next_due: "2027-01-10", next_n: 2, days_overdue: 0, pay_status: "owe", ...o,
});

describe("payments list", () => {
  const rows = [a({ id: "p", pay_status: "paid", next_due: null }), a({ id: "o2", next_due: "2027-02-01" }), a({ id: "l", pay_status: "late", next_due: "2026-12-01", team: "Team 02" }), a({ id: "o1", customer_phone: "07701234567" })];
  it("shows late first, then the soonest due, paid last", () => {
    expect(shownAccounts(rows, "").map((r) => r.id)).toEqual(["l", "o1", "o2", "p"]);
  });
  it("'still owe' includes the late ones", () => {
    expect(shownAccounts(rows, "owe").map((r) => r.id)).toEqual(["l", "o1", "o2"]);
  });
  it("filters by team and searches the phone", () => {
    const f = { status: "" as const, team: "", plan: "", q: "" };
    expect(matchAccounts(rows, { ...f, team: "Team 02" }).map((r) => r.id)).toEqual(["l"]);
    expect(matchAccounts(rows, { ...f, q: "0770" }).map((r) => r.id)).toEqual(["o1"]);
  });
});

describe("the note for a delete", () => {
  it("is one tidy line", () => expect(cleanReason("  أُدخل \n  مرتين ")).toBe("أُدخل مرتين"));
  it("must say something, up to 500 letters", () => {
    expect(cleanReason("  a ")).toBeNull();
    expect(cleanReason("x".repeat(500))).toHaveLength(500);
    expect(cleanReason("x".repeat(501))).toBeNull();
  });
});
