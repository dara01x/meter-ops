import { describe, expect, it } from "vitest";
import type { StockBatch, StockMeter } from "@/data/stock";
import { attention, iraqMonth, parseSerials, sheetSerials, stockCounts, stockShown, NO_STOCK_FILTERS, whyText } from "./stockModel";

const m = (p: Partial<StockMeter>): StockMeter => ({
  serial: "10000", status: "warehouse", in_stock: true, team: null, installation_id: null, task_id: null, inst_team: null, customer_name: null,
  installed_at: null, issued_team: null, issued_at: null, last_code: null, last_kind: null, last_at: null, last_note: null, ...p,
});

describe("parseSerials", () => {
  it("reads lines, commas, Arabic digits and drops repeats", () => {
    expect(parseSerials("14566880100\n١٤٥٦٦٨٨٠١٠١, 14566880100\t14566880102").serials).toEqual(["14566880100", "14566880101", "14566880102"]);
  });
  it("expands a range, either way round, keeping leading zeros", () => {
    expect(parseSerials("00100 - 00103").serials).toEqual(["00100", "00101", "00102", "00103"]);
    expect(parseSerials("14566880147 – 14566880145").serials).toEqual(["14566880145", "14566880146", "14566880147"]);
  });
  it("keeps non-numbers for the check and refuses huge ranges", () => {
    expect(parseSerials("abc 12345").serials).toEqual(["abc", "12345"]);
    const r = parseSerials("10000 - 99999");
    expect(r.tooMany).toBe(true);
    expect(r.serials).toEqual([]);
  });
  it("ranges with different lengths are two numbers", () => {
    expect(parseSerials("12345-123456").serials).toEqual(["12345", "123456"]);
  });
});

describe("sheetSerials", () => {
  it("takes the column with the most meter numbers", () => {
    expect(sheetSerials([["No", "Meter"], ["1", "14566880100"], ["2", "١٤٥٦٦٨٨٠١٠١"], ["3", "x"], ["4", "14566880100"]])).toEqual(["14566880100", "14566880101"]);
    expect(sheetSerials([["a"], ["b"]])).toEqual([]);
  });
});

describe("counts, filters and attention", () => {
  const now = Date.parse("2026-12-20T09:00:00Z");
  const rows = [
    m({ serial: "11111", status: "warehouse" }),
    m({ serial: "22222", status: "team", team: "Team 01", issued_team: "Team 01", issued_at: "2026-12-01T08:00:00Z" }),
    m({ serial: "33333", status: "installed", team: "Team 01", issued_team: "Team 01", inst_team: "Team 02", task_id: "INS-0009" }),
    m({ serial: "44444", status: "installed", in_stock: false, inst_team: "Team 03", task_id: "INS-0010", customer_name: "Ali" }),
    m({ serial: "55555", status: "damaged" }),
    m({ serial: "66666", status: "team", team: "Team 02", issued_team: "Team 02", issued_at: "2026-12-15T08:00:00Z" }),
  ];
  const b = (p: Partial<StockBatch>): StockBatch => ({ id: 1, code: "SM-0001", kind: "return", team: null, note: "x", meter_count: 2, by_user: null, at: "2026-12-10T08:00:00Z", undone_by: null, undone_at: null, undo_reason: null, ...p });
  it("counts each status, returns this Iraq month and no record", () => {
    const c = stockCounts(rows, [b({}), b({ undone_at: "x" }), b({ at: "2026-11-30T21:30:00Z" }), b({ at: "2026-11-30T20:00:00Z" }), b({ kind: "issue" })], now);
    expect(c).toEqual({ warehouse: 1, team: 2, installed: 2, damaged: 1, returned: 4, noRecord: 1 });
    expect(iraqMonth("2026-11-30T21:00:00Z")).toBe("2026-12");
  });
  it("filters by status, team (installing team for installed), no record and search", () => {
    expect(stockShown(rows, { ...NO_STOCK_FILTERS, team: "Team 02" }).map((r) => r.serial)).toEqual(["33333", "66666"]);
    expect(stockShown(rows, { ...NO_STOCK_FILTERS, status: "installed", noRecord: true }).map((r) => r.serial)).toEqual(["44444"]);
    expect(stockShown(rows, { ...NO_STOCK_FILTERS, q: "ins-0009" }).map((r) => r.serial)).toEqual(["33333"]);
    expect(stockShown(rows, { ...NO_STOCK_FILTERS, q: "٤٤٤" }).map((r) => r.serial)).toEqual(["44444"]);
  });
  it("lists meters needing attention", () => {
    expect(attention(rows, now).map((a) => [a.serial, a.kind])).toEqual([["33333", "other_team"], ["44444", "no_record"], ["22222", "long"]]);
  });
  it("explains why a number cannot move", () => {
    const r = { serial: "1", ok: false, why: "not_in_warehouse", cur_status: "team", cur_team: "Team 05", installation_id: null, task_id: null } as const;
    expect(whyText(r)).toEqual(["skWhyWithTeam", { team: "Team 05" }]);
    expect(whyText({ ...r, cur_status: "damaged" })[0]).toBe("skWhyNotWh");
  });
});

describe("serverKey", () => {
  it("knows the database's refusals", async () => {
    const { serverKey } = await import("./stockModel");
    expect(serverKey("A meter of this movement moved since; undo the later movement first.")).toBe("skErrLater");
    expect(serverKey("something else")).toBeNull();
  });
});
