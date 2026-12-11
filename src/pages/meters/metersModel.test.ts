import { describe, expect, it } from "vitest";
import type { ControlMeter } from "@/data/control";
import { commFits, commRows, guessComm, meterCounts, metersShown, NO_FILTERS, parseSeen } from "./metersModel";

const m = (p: Partial<ControlMeter>): ControlMeter => ({
  id: "x", task_id: "INS-0001", customer_name: "علي", customer_account: "3301", new_serial: "14566", team: "Team 01", area: null, feeder: "F1",
  transformer: null, meter_type: "single_phase", is_encroachment: false, latitude: null, longitude: null, reviewed_at: null, reviewed_by: null,
  hexing: "not_sent", hexing_file: null, hexing_at: null, hexing_msg: null, comm: null, comm_at: null, comm_seen_at: null, comm_hand: false,
  issue_id: null, issue_reason: null, issue_note: null, issue_at: null, issue_by: null, ...p,
});
const rows = [
  m({ id: "a", hexing: "registered", comm: true }),
  m({ id: "b", hexing: "registered", comm: false, issue_id: 1, issue_reason: "no_comm", team: "Team 02" }),
  m({ id: "c", hexing: "in_file", feeder: "F2", customer_name: "أحمد" }),
];

describe("Meters page", () => {
  it("counts the five cards", () => expect(meterCounts(rows)).toEqual({ all: 3, registered: 2, yes: 1, no: 1, issues: 1 }));
  it("filters by each status, team, feeder and search", () => {
    const ids = (f: Partial<typeof NO_FILTERS>) => metersShown(rows, { ...NO_FILTERS, ...f }).map((r) => r.id).join("");
    expect(ids({ comm: "no" })).toBe("b"); expect(ids({ comm: "none" })).toBe("c"); expect(ids({ comm: "yes" })).toBe("a");
    expect(ids({ issue: "open" })).toBe("b"); expect(ids({ issue: "none" })).toBe("ac");
    expect(ids({ hexing: "registered" })).toBe("ab"); expect(ids({ team: "Team 02" })).toBe("b"); expect(ids({ feeder: "F2" })).toBe("c");
    expect(ids({ q: "احمد" })).toBe("c");
  });
});

describe("Communication report", () => {
  const headers = ["Meter Address", "Online Status", "Last Comm Time"];
  const data = [["14566875870", "Online", "2026-12-12 08:00"], ["14566875102", "Offline", ""], ["", "Online", ""]];
  it("guesses the columns and the 'communicating' values", () =>
    expect(guessComm(headers, data)).toEqual({ meter: "Meter Address", status: "Online Status", ok: ["Online"], seen: "Last Comm Time" }));
  it("no status column: every row communicates", () => expect(guessComm(["Serial"], [["14566875870"]])).toEqual({ meter: "Serial", status: "=ok", ok: [], seen: "" }));
  it("builds the rows (Iraq time → UTC), skipping rows without a meter number", () => {
    const r = commRows(headers, data, guessComm(headers, data));
    expect(r.map((x) => [x.m, x.ok, x.seen])).toEqual([["14566875870", true, "2026-12-12T05:00:00.000Z"], ["14566875102", false, null]]);
  });
  it("reads times: day first, Excel day numbers, with a zone", () => {
    expect(parseSeen("12/12/2026 08:30")).toBe("2026-12-12T05:30:00.000Z");
    expect(parseSeen("46368.5")).toBe(new Date(Date.UTC(2026, 11, 12, 9, 0)).toISOString());
    expect(parseSeen("2026-12-12T08:00:00Z")).toBe("2026-12-12T08:00:00.000Z");
    expect(parseSeen("soon")).toBeNull(); expect(parseSeen("")).toBeNull();
  });
  it("keeps last time's choice only if it fits", () => {
    expect(commFits({ meter: "Meter Address", status: "=ok", ok: [], seen: "" }, headers)).toBe(true);
    expect(commFits({ meter: "Meter Address", status: "Status", ok: [], seen: "" }, headers)).toBe(false);
  });
});
