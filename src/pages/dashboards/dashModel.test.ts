import { describe, expect, it } from "vitest";
import type { DashField, DashMap, DashMonitor, DashOverview, DashPoint, DashTech } from "@/data/dash";
import { attentionCounts, buckets, dayList, dur, hhmm, pct, pct1, periodRange, pointCat, rampStep, reasonKey, sumBy, workbook, workbook2 } from "./dashModel";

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
    const f = { from: "2026-12-08", to: "2026-12-09", all: { installed: 3, days: 2, accepted: 2, returned: 0, waiting: 1, techs: 1, first_avg: 500, last_avg: 600, gap: 50, target: null, done: null, teams: 1 },
      teams: [{ team: "Team 01", installed: 3, days: 2, accepted: 2, returned: 0, waiting: 1, techs: 1, first_avg: 500, last_avg: 600, gap: 50, target: null, done: null }],
      team_days: [{ team: "Team 01", day: "2026-12-08", n: 2 }, { team: "Team 01", day: "2026-12-09", n: 1 }], reasons: [{ reason: "none", n: 1 }], techs: [{ technician: "Ali", team: "Team 01", installed: 3, returned: 0 }] } as DashField;
    const w = workbook((k) => k, o, f, { period: "x", team: "y" });
    expect(w.map((s) => s.name)).toEqual(["dbXlSummary", "dbXlDaily", "dbXlTeams", "dbXlTechs", "dbXlFeeders", "dbXlReturns", "dbAttT"]);
    expect(w[1].rows[1]).toEqual(["2026-12-08", 2, 2, 2]);
    expect(w[2].rows[1]).toEqual(["Team 01", 3, 2, 1.5, 2, 0, 1, 1, "08:20", "10:00", 50, null, null]);
    expect(w[6].rows[1]).toEqual(["dbAtt_not_comm", "INS-0001", "14566880100", "Team 01"]);
  });
});


describe("phase 29 helpers", () => {
  const t = ((k: string) => ({ dbDurMin: "{n} min", dbDurH: "{n} h", dbDurD: "{n} days" } as Record<string, string>)[k] ?? k) as never;
  it("formats durations", () => {
    expect(dur(t, null)).toBe("—");
    expect(dur(t, 0.25)).toBe("15 min");
    expect(dur(t, 0.001)).toBe("1 min");
    expect(dur(t, 7.04)).toBe("7 h");
    expect(dur(t, 47.9)).toBe("47.9 h");
    expect(dur(t, 72)).toBe("3 days");
  });
  it("colours a meter by where it is now", () => {
    const p = (status: string, hexing: string | null, comm: boolean | null, issue: boolean): DashPoint =>
      ["id", "INS-1", "1", "Team 01", 33.7, 44.6, 5, status, hexing, comm, issue, 1, 10];
    expect(pointCat(p("pending", null, null, false))).toBe("inst");
    expect(pointCat(p("returned", null, null, false))).toBe("inst");
    expect(pointCat(p("approved", "not_sent", null, false))).toBe("acc");
    expect(pointCat(p("approved", "registered", false, false))).toBe("reg");
    expect(pointCat(p("approved", "registered", true, false))).toBe("comm");
    expect(pointCat(p("approved", "registered", true, true))).toBe("issue");
  });
  it("steps the coverage colour", () => {
    expect([0, 0.05, 0.1, 0.3, 0.6, 1].map(rampStep)).toEqual([-1, 0, 1, 2, 3, 4]);
  });
  it("adds only the sheets this person may read", () => {
    const m: DashMap = { cell: { lat: 1, lon: 1 }, cards: { meters: 1, no_gps: 0, transformers_used: 1, transformers: 2, customers: 10, started_customers: 4, started_meters: 1, weak_gps: 0, outside: 0 },
      points: [["id", "INS-1", "123", "Team 01", 33.7, 44.6, 8, "approved", "registered", true, false, 7, 42]], cells: [[1, 1, 4, 1]],
      transformers: [[7, "T 01", "F 1", 33.7, 44.6, 4, 1], [8, "T 02", null, 33.8, 44.7, null, 0]] };
    const v: DashMonitor = { from: "2026-12-01", to: "2026-12-02", cards: { accepted: 1, registered: 1, communicating: 1, not_communicating: 0, outdated: 0, outdated_days: 3, acc_to_reg_h: 2 },
      steps: [{ step: "review", n: 1, avg_h: 1, p90_h: 1 }], waiting: [], waiting_list: [{ step: "review", task_id: "INS-2", new_serial: "9", team: "Team 01", since: "2026-12-01T00:00:00Z" }],
      comm_daily: [{ day: "2026-12-01", comm: 1, not_comm: 0 }], feeders: [], refusals: [] };
    const k: DashTech = { from: null, to: null, cards: { opened: 0, closed: 0, open_now: 0, urgent_now: 0, fix_avg_h: null, sent_back: 0, reopened: 0 },
      daily: [], stages: [], engineers: [], reasons: [], open: [],
      tickets: [{ code: "TK-1", task_id: "INS-1", new_serial: "123", team: "Team 01", engineer: "E", status: "closed", priority: "normal", opened_at: "2026-12-01T00:00:00Z", closed_at: "2026-12-01T06:30:00Z" }] };
    const all = workbook2(t, { m, v, k }, Date.parse("2026-12-03T12:00:00Z"));
    expect(all.map((s) => s.name)).toEqual(["dbXlTrs", "dbXlPos", "dbXlSteps", "dbXlWait", "dbXlComm", "dbXlTk"]);
    expect(all[0].rows).toEqual([expect.any(Array), ["T 01", "F 1", 4, 1, "25%", 33.7, 44.6]]);
    expect(all[1].rows[1]).toEqual(["INS-1", "123", "Team 01", 33.7, 44.6, 8, "T 01", "F 1", 42, "dbMpC_comm"]);
    expect(all[3].rows[1][5]).toBe(2);
    expect(all[5].rows[1][11]).toBe(6.5);
    expect(workbook2(t, { v, k }).map((s) => s.name)).toEqual(["dbXlSteps", "dbXlWait", "dbXlComm", "dbXlTk"]);
  });
});
