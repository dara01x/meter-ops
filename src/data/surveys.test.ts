import { describe, expect, it } from "vitest";
import { surveyCounts, surveyReady, surveysSheet, type Survey } from "./surveys";

const s = (o: Partial<Survey>): Survey => ({ id: "x", collector_id: "c", surveyed_at: "2026-12-22T08:00:00Z", latitude: 33.75, longitude: 44.65, accuracy_m: 8,
  has_account: true, coupon_match: true, nizami: true, phase: null, wrong: null, comment: null, result: "matching", transformer_id: 1, feeder_id: 2, collector_name: "Ali", meter: null, ...o });

describe("bill collector survey", () => {
  it("is ready when the questions that apply are answered", () => {
    expect(surveyReady({ hasAccount: false, couponMatch: null, nizami: null, phase: null, wrong: null })).toBe(true);
    expect(surveyReady({ hasAccount: true, couponMatch: null, nizami: null, phase: null, wrong: null })).toBe(false);
    expect(surveyReady({ hasAccount: true, couponMatch: false, nizami: true, phase: null, wrong: null })).toBe(true);
    expect(surveyReady({ hasAccount: true, couponMatch: true, nizami: false, phase: null, wrong: null })).toBe(false);
    expect(surveyReady({ hasAccount: true, couponMatch: true, nizami: false, phase: null, wrong: "three_meter_single_cable" })).toBe(true);
  });
  it("counts each colour group: red تجاوز, orange غير نظامي, grey نظامي, green when a meter is installed there", () => {
    const c = surveyCounts([s({ result: "tajawuz", has_account: false, nizami: null }), s({ nizami: false }), s({}), s({ meter: "INS-0001" }), s({ result: "tajawuz", meter: "INS-0002" })]);
    expect(c).toEqual({ all: 5, tajawuz: 1, not_nizami: 1, nizami: 1, done: 2 });
  });
  it("writes one sheet row per survey, in Arabic", () => {
    const rows = surveysSheet([s({ result: "not_matching", coupon_match: false, nizami: false, wrong: "single_meter_three_cable", comment: "ok" })],
      (id) => (id === 1 ? "T 01-01" : id === 2 ? "01 - الشهيد" : ""));
    expect(rows).toHaveLength(2);
    expect(rows[1].slice(1, 9)).toEqual(["Ali", "غير مطابق", "نعم", "غير مطابق", "غير نظامي", "", "مقياس أحادي الطور على كيبل ثلاثي الطور", "ok"]);
    expect(rows[1][9]).toBe("T 01-01");
  });
});
