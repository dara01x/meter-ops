import { describe, expect, it } from "vitest";
import { surveyCounts, surveyReady, surveysSheet, type Survey, type SurveyPhoto } from "./surveys";

const s = (o: Partial<Survey>): Survey => ({ id: "x", collector_id: "c", surveyed_at: "2026-12-22T08:00:00Z", latitude: 33.75, longitude: 44.65, accuracy_m: 8,
  has_meter: true, photo_meter: "m", has_paper: true, photo_paper: "p", coupon_match: true, nizami: true, phase: null, wrong: null, comment: null, result: "matching", transformer_id: 1, feeder_id: 2, collector_name: "Ali", meter: null, ...o });

describe("bill collector survey", () => {
  const photo: SurveyPhoto = { id: "p", blob: new Blob() };
  const none = { hasMeter: null, photoMeter: null, hasPaper: null, photoPaper: null, couponMatch: null, nizami: null, phase: null, wrong: null };
  it("always needs both questions, and a photo for each yes", () => {
    expect(surveyReady(none)).toBe(false);
    expect(surveyReady({ ...none, hasMeter: false })).toBe(false);
    expect(surveyReady({ ...none, hasMeter: false, hasPaper: false })).toBe(true); // تجاوز
    expect(surveyReady({ ...none, hasMeter: false, hasPaper: true })).toBe(false);
    expect(surveyReady({ ...none, hasMeter: false, hasPaper: true, photoPaper: photo })).toBe(true); // تجاوز, no matching question
    expect(surveyReady({ ...none, hasMeter: true, hasPaper: false, nizami: true, phase: "single" })).toBe(false);
    expect(surveyReady({ ...none, hasMeter: true, photoMeter: photo, hasPaper: false, nizami: true, phase: "single" })).toBe(true);
  });
  it("asks matching only when both are there, then the phase or what is wrong", () => {
    const both = { ...none, hasMeter: true, photoMeter: photo, hasPaper: true, photoPaper: photo };
    expect(surveyReady({ ...both, nizami: true, phase: "three" })).toBe(false);
    expect(surveyReady({ ...both, couponMatch: false, nizami: true })).toBe(false);
    expect(surveyReady({ ...both, couponMatch: false, nizami: true, phase: "three" })).toBe(true);
    expect(surveyReady({ ...both, couponMatch: true, nizami: false })).toBe(false);
    expect(surveyReady({ ...both, couponMatch: true, nizami: false, wrong: "three_meter_single_cable" })).toBe(true);
  });
  it("counts each colour group: red تجاوز, orange غير نظامي, grey نظامي, green when a meter is installed there", () => {
    const c = surveyCounts([s({ result: "tajawuz", has_meter: false, nizami: null }), s({ nizami: false }), s({}), s({ meter: "INS-0001" }), s({ result: "tajawuz", meter: "INS-0002" })]);
    expect(c).toEqual({ all: 5, tajawuz: 1, not_nizami: 1, nizami: 1, done: 2 });
  });
  it("writes one sheet row per survey, in Arabic", () => {
    const rows = surveysSheet([s({ result: "not_matching", coupon_match: false, nizami: false, wrong: "single_meter_three_cable", comment: "ok" })],
      (id) => (id === 1 ? "T 01-01" : id === 2 ? "01 - الشهيد" : ""));
    expect(rows).toHaveLength(2);
    expect(rows[1].slice(1, 10)).toEqual(["Ali", "غير مطابق", "نعم", "نعم", "غير مطابق", "غير نظامي", "", "مقياس أحادي الطور على كيبل ثلاثي الطور", "ok"]);
    expect(rows[1][10]).toBe("T 01-01");
  });
});
