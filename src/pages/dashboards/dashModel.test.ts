import { describe, expect, it } from "vitest";
import type { DashField, DashOverview } from "@/data/dash";
import { attentionCounts, buckets, dayList, hhmm, pct, pct1, periodRange, reasonKey, sumBy, workbook } from "./dashModel";

describe("period", () => {
  const now = new Date("2026-12-12T22:30:00Z"); // already 13 Dec in Iraq
  it("counts Iraq days, both ends included", () => {
    expect(periodRange("today", { from: "", to: "" }, now)).toEqual({ from: "2026-12-13", to: "2026-12-13" });
    expect(periodRange("7", { from: "", to: "" }, now)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    expect(periodRange("all", { from: "", to: "" }, now)).toEqual({ from: null, to: null });
  });
  it("puts custom dates in order and leaves an empty end open", () => {
    expect(periodRange("custom", { from: "2026-12-10", to: "2026-12-04" }, now)).toEqual({ from: "2026-12-04", to: "2026-12-10" });
    expect(periodRange("custom", { from: "2026-12-04", to: "" }, now)).toEqual({ from: "2026-12-04", to: null });
  });
});

describe("formats and buckets", () => {
  it("formats minutes and percents", () => {
    expect(hhmm(530)).toBe("08:50");
    expect(hhmm(null)).toBe("—");
    expect(pct(231, 262)).toBe("88%");
    expect(pct(1, 0)).toBe("—");
    expect(pct1(5, 221)).toBe("2.3%");
  });
  it("one column a day up to 45 days, else a week", () => {
    expect(dayList("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(dayList(null, "2026-12-02")).toEqual([]);
    const long = dayList("2026-10-01", "2026-12-12");
    const b = buckets(long);
    expect(b.length).toBe(Math.ceil(long.length / 7));
    expect(b[0].days.length).toBe(7);
    expect(sumBy(b[0], new Map([["2026-10-01", 3], ["2026-10-07", 2], ["2026-10-08", 9]]))).toBe(5);
    expect(buckets(dayList("2026-12-01", "2026-12-03")).map((x) => x.label)).toEqual(["01/12", "02/12", "03/12"]);
  });
  it("counts attention lists, urgent tickets inside tickets", () => {
    const c = attentionCounts([{ kind: "ticket", task_id: "a", new_serial: null, team: null }, { kind: "ticket_urgent", task_id: "b", new_serial: null, team: null }, { kind: "refused", task_id: "c", new_serial: null, team: null }]);
    expect([c.ticket, c.ticket_urgent, c.refused, c.not_comm]).toEqual([2, 1, 1, 0]);
    expect(reasonKey("none")).toBe("dbNoReason");
    expect(reasonKey("photo")).toBe("rvRPhoto");
  });
});

describe("workbook", () => {
  it("makes the seven sheets and keeps meter numbers as text", () => {
    const o = { from: "2026-12-08", to: "2026-12-09", cards: { installed: 3, accepted: 2, waiting: 1, waiting_oldest: null, returned_now: 0, sent_hexing: 0, registered: 0, refused: 0, communicating: 0, not_communicating: 0, outdated: 0, issues_open: 0, tickets_open: 0, tickets_urgent: 0, previous: 1, installed_all: 3, customers: 10, outdated_days: 3 },
      daily: [{ day: "2026-12-08", installed: 2, accepted: 2 }, { day: "2026-12-09", installed: 1, accepted: 0 }], feeders: [{ feeder: "F1", installed: 3, accepted: 2, registered: 0, communicating: 0 }],
      attention: [{ kind: "not_comm", task_id: "INS-0001", new_serial: "14566880100", team: "Team 01" }] } as DashOverview;
    const f = { from: "2026-12-08", to: "2026-12-09", all: { installed: 3, days: 2, accepted: 2, returned: 0, waiting: 1, techs: 1, first_avg: 500, last_avg: 600, gap: 50, target: null, teams: 1 },
      teams: [{ team: "Team 01", installed: 3, days: 2, accepted: 2, returned: 0, waiting: 1, techs: 1, first_avg: 500, last_avg: 600, gap: 50, target: null }],
      team_days: [{ team: "Team 01", day: "2026-12-08", n: 2 }, { team: "Team 01", day: "2026-12-09", n: 1 }], reasons: [{ reason: "none", n: 1 }], techs: [{ technician: "Ali", team: "Team 01", installed: 3, returned: 0 }] } as DashField;
    const w = workbook((k) => k, o, f, { period: "x", team: "y" });
    expect(w.map((s) => s.name)).toEqual(["dbXlSummary", "dbXlDaily", "dbXlTeams", "dbXlTechs", "dbXlFeeders", "dbXlReturns", "dbAttT"]);
    expect(w[1].rows[1]).toEqual(["2026-12-08", 2, 2, 2]);
    expect(w[2].rows[1]).toEqual(["Team 01", 3, 2, 1.5, 2, 0, 1, 1, "08:20", "10:00", 50, null]);
    expect(w[6].rows[1]).toEqual(["dbAtt_not_comm", "INS-0001", "14566880100", "Team 01"]);
  });
});
