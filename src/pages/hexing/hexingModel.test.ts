import { describe, expect, it } from "vitest";
import { choiceFits, guessColumns, meterNo, resultRows, resultValues, splitTable } from "./hexingModel";

const table = [
  [],
  ["MeterNo", "CustomerNo", "Result", "Message", "Result"],
  ["14566875870", "330288341120", "Failed", "Meter already exists", "x"],
  ["١٤٥٦٦٨٧٥١٠٢", "330288340017", "Success", "", ""],
  ["'14566874998.0", "", "Success", "", ""],
  ["", "330288390001", "Failed", "Account not found", ""],
];

describe("HEXING's result file", () => {
  const { headers, data } = splitTable(table);
  it("finds the headings and names repeated ones", () => {
    expect(headers).toEqual(["MeterNo", "CustomerNo", "Result", "Message", "Result (2)"]);
    expect(data).toHaveLength(4);
  });
  it("cleans meter numbers", () => expect(meterNo(" ١٤٥ 66'.0")).toBe("14566"));
  it("guesses the columns and the 'registered' values", () => {
    expect(guessColumns(headers, data)).toEqual({ meter: "MeterNo", result: "Result", reason: "Message", ok: ["Success"] });
    expect(resultValues(headers, data, "Result")).toEqual([["Failed", 2], ["Success", 2]]);
  });
  it("guesses the meter column by its numbers when no heading says so", () => {
    expect(guessColumns(["A", "B"], [["x", "14566875870"], ["y", "14566875102"]]).meter).toBe("B");
  });
  it("builds the rows: rows without a meter number are skipped, the reason kept for refused", () => {
    const rows = resultRows(headers, data, { meter: "MeterNo", result: "Result", reason: "Message", ok: ["Success"] });
    expect(rows.map((r) => [r.m, r.ok, r.msg])).toEqual([
      ["14566875870", false, "Meter already exists"], ["14566875102", true, undefined], ["14566874998", true, undefined]]);
    expect(rows[0].raw).toEqual({ MeterNo: "14566875870", CustomerNo: "330288341120", Result: "Failed", Message: "Meter already exists", "Result (2)": "x" });
  });
  it("no result column: every row registered, or every row refused", () => {
    expect(resultRows(headers, data, { meter: "MeterNo", result: "=bad", reason: "", ok: [] }).every((r) => !r.ok)).toBe(true);
    expect(resultRows(headers, data, { meter: "MeterNo", result: "=ok", reason: "", ok: [] }).every((r) => r.ok)).toBe(true);
  });
  it("keeps last time's choice only if its columns are all in the file", () => {
    expect(choiceFits({ meter: "MeterNo", result: "Result", reason: "", ok: [] }, headers)).toBe(true);
    expect(choiceFits({ meter: "Meter", result: "Result", reason: "", ok: [] }, headers)).toBe(false);
    expect(choiceFits({ meter: "MeterNo", result: "=ok", reason: "Note", ok: [] }, headers)).toBe(false);
    expect(choiceFits(null, headers)).toBe(false);
  });
});
