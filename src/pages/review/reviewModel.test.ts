import { describe, expect, it } from "vitest";
import type { ReviewRow } from "@/data/review";
import { afterAction, buttonCounts, checkList, feederGroups, mustRetake, neighbour, shownRows, stateOf, tabCounts, type Filters } from "./reviewModel";

const row = (o: Partial<ReviewRow>): ReviewRow => ({
  id: "x", task_id: "INS-0001", team: "Team 01", technician: "Karrar", customer_name: "Zainab Abbas", customer_account: "330100000001", customer_id: null,
  area: "A", feeder: "F", transformer: "T1", transformer_id: null, meter_type: "single_phase", old_serial: null, old_reading: null, new_serial: "14566876232", new_reading: 0,
  latitude: 33.7, longitude: 44.6, gps_accuracy_m: 10, photo_old: null, photo_new: "n", photo_final: "f", photo_seal_top: "t", photo_seal_bottom: "b", photo_coupon: "c",
  notes: null, status: "pending", review_note: null, reviewed_by: null, reviewed_at: null, submitted_by: "u", submitted_at: "2026-12-10T10:00:00Z", captured_at: null,
  source: "mini", new_serial_scanned: false, is_encroachment: false, checks: [], return_reasons: null, retake_photos: null, resent_at: null, work_task: null,
  seal_top_no: null, seal_bottom_no: null, seal_from_photo: false, customer_phone: null, ...o,
});
const F: Filters = { tab: "pending", team: "", type: "", range: "all", warnOnly: false, q: "", by: "", feeder: "", kind: "", note: false, from: "", to: "" };
const NOW = Date.parse("2026-12-11T12:00:00Z");

describe("review list", () => {
  const rows = [
    row({ id: "a", submitted_at: "2026-12-10T10:00:00Z" }),
    row({ id: "b", submitted_at: "2026-12-09T10:00:00Z", checks: [{ k: "far", m: 120 }] }),
    row({ id: "c", status: "returned", team: "Team 02", submitted_at: "2026-12-10T11:00:00Z" }),
    row({ id: "d", status: "approved", submitted_at: "2026-10-01T10:00:00Z" }),
  ];
  it("counts the tabs", () => {
    expect(tabCounts(rows, F, NOW)).toEqual({ pending: 2, returned: 1, approved: 1, all: 4 });
  });
  it("waiting first by the oldest, others newest first", () => {
    expect(shownRows(rows, F, NOW).map((r) => r.id)).toEqual(["b", "a"]);
    expect(shownRows(rows, { ...F, tab: "all" }, NOW).map((r) => r.id)).toEqual(["c", "a", "b", "d"]);
  });
  it("filters by team, warnings, date and words (Arabic digits too)", () => {
    expect(shownRows(rows, { ...F, tab: "all", team: "Team 02" }, NOW).map((r) => r.id)).toEqual(["c"]);
    expect(shownRows(rows, { ...F, warnOnly: true }, NOW).map((r) => r.id)).toEqual(["b"]);
    expect(shownRows(rows, { ...F, tab: "all", range: "30d" }, NOW).map((r) => r.id)).not.toContain("d");
    expect(shownRows(rows, { ...F, tab: "all", q: "٣٣٠١٠٠٠٠٠٠٠١" }, NOW)).toHaveLength(4);
    expect(shownRows(rows, { ...F, tab: "all", q: "zaynab" }, NOW)).toHaveLength(0);
  });
  it("a fixed record that waits again is marked", () => {
    expect(stateOf(row({ resent_at: "2026-12-11T09:00:00Z" }))).toBe("again");
    expect(stateOf(row({ status: "returned", resent_at: "2026-12-11T09:00:00Z" }))).toBe("returned");
  });
  it("finds the next record after one leaves", () => {
    const l = [{ id: "1" }, { id: "2" }, { id: "3" }];
    expect(afterAction(l, "2")).toBe("3");
    expect(afterAction(l, "3")).toBe("2");
    expect(afterAction([{ id: "1" }], "1")).toBeNull();
    expect(neighbour(l, "1", -1)).toBeNull();
  });
  it("lists every check, with the warning where there is one", () => {
    const c = checkList({ source: "app", checks: [{ k: "late", min: 120 }] });
    expect(c).toHaveLength(9);
    expect(c.find((x) => x.kind === "late")?.flag?.min).toBe(120);
    expect(c.filter((x) => x.flag)).toHaveLength(1);
    expect(checkList({ source: "mini", checks: [] })).toHaveLength(6);
  });
});

describe("Omed's four filters", () => {
  const rows = [
    row({ id: "a", submitted_by: "u1", feeder: "01 - الشهيد", is_encroachment: true, notes: "خطر" }),
    row({ id: "b", submitted_by: "u1", feeder: "شهيد١", notes: "  " }),
    row({ id: "c", submitted_by: "u2", feeder: "الشهيد", notes: "نصب جديد", status: "approved" }),
    row({ id: "d", submitted_by: "u2", feeder: "یوسف", is_encroachment: true }),
  ];
  const all: Filters = { ...F, tab: "all" };
  const ids = (f: Partial<Filters>) => shownRows(rows, { ...all, ...f }, NOW).map((r) => r.id).sort().join("");
  it("supervisor, feeder, kind and note, alone and together", () => {
    expect(ids({ by: "u1" })).toBe("ab");
    expect(ids({ feeder: feederGroups(rows).keyOf.get("شهيد١")! })).toBe("abc");
    expect(ids({ kind: "enc" })).toBe("ad");
    expect(ids({ kind: "normal" })).toBe("bc");
    expect(ids({ note: true })).toBe("ac");
    expect(ids({ note: true, kind: "normal", by: "u2" })).toBe("c");
  });
  it("the button numbers follow the tab and the other filters, not their own", () => {
    expect(buttonCounts(rows, all, NOW)).toEqual({ enc: 2, normal: 2, note: 2 });
    expect(buttonCounts(rows, { ...all, kind: "enc" }, NOW)).toEqual({ enc: 2, normal: 2, note: 1 });
    expect(buttonCounts(rows, { ...F, by: "u2" }, NOW)).toEqual({ enc: 1, normal: 0, note: 0 });
  });
  it("shows one feeder once, in its most used spelling, and never joins two real feeders", () => {
    const g = (...x: string[]) => feederGroups(x.map((feeder) => ({ feeder })));
    expect(g("الشهيد - 01", "01 - الشهيد", "01 - الشهيد", "الشهيد ٠١", "شهید۱", "شهيد", "").options.map((o) => o.label)).toEqual(["01 - الشهيد"]);
    expect(g("04 - حي العمال 1", "05 - حي العمال 2", "06 - حي العمال 3", "حي العمال 2").options).toHaveLength(3);
    const x = g("04 - حي العمال 1", "05 - حي العمال 2", "حي العمال ٢", "حي العمال");
    expect(x.keyOf.get("حي العمال ٢")).toBe(x.keyOf.get("05 - حي العمال 2"));
    expect(x.options).toHaveLength(3); // the bare name fits both, so it stays alone
    expect(g("10 - المعسكر", "10 - جبينات", "12 - سعد 1", "23 - سعد 2").options).toHaveLength(4);
  });
});

describe("chosen dates", () => {
  // Iraq is 3 hours ahead: 21:30 UTC on the 9th is already the 10th there.
  const rows = [row({ id: "a", submitted_at: "2026-12-09T20:59:00Z" }), row({ id: "b", submitted_at: "2026-12-09T21:30:00Z" }), row({ id: "c", submitted_at: "2026-12-10T20:59:59Z" }), row({ id: "d", submitted_at: "2026-10-01T10:00:00Z" })];
  const ids = (f: Partial<Filters>) => shownRows(rows, { ...F, tab: "all", range: "dates", ...f }, NOW).map((r) => r.id).sort().join("");
  it("whole Iraq days, both ends included, one end may be empty", () => {
    expect(ids({ from: "2026-12-10", to: "2026-12-10" })).toBe("bc");
    expect(ids({ to: "2026-12-09" })).toBe("ad");
    expect(ids({ from: "2026-12-09" })).toBe("abc");
    expect(ids({ from: "2026-12-11", to: "2026-12-10" })).toBe("");
  });
  it("the days count only when dates are chosen", () => {
    expect(ids({ range: "all", from: "2026-12-10", to: "2026-12-10" })).toBe("abcd");
  });
});

describe("seals sheet", () => {
  it("lists the records oldest first, numbered, with the company's Arabic headings", async () => {
    const { sealsSheet } = await import("@/data/review");
    const s = sealsSheet([
      row({ id: "b", submitted_at: "2026-12-10T12:00:00Z", customer_name: "B", old_serial: "9", new_serial: "22", seal_top_no: "301", seal_bottom_no: "302" }),
      row({ id: "a", submitted_at: "2026-12-10T08:00:00Z", customer_name: "A", new_serial: "11" }),
    ]);
    expect(s[0]).toEqual(["ت", "الاسم", "رقم الحساب", "رقم المقياس", "رقم المقياس الجديد", "رقم الختم العلوي", "رقم الختم السفلي"]);
    expect(s[1]).toEqual([1, "A", "330100000001", null, "11", null, null]);
    expect(s[2]).toEqual([2, "B", "330100000001", "9", "22", "301", "302"]);
  });
});

describe("photos to take again", () => {
  it("adds a needed photo the office deleted, on app records only", () => {
    expect(mustRetake(row({ retake_photos: ["new"], photo_coupon: null }))).toEqual(["new"]);
    const app = { source: "app", work_task: "w" } as Partial<ReviewRow>;
    expect(mustRetake(row({ ...app, retake_photos: ["new", "coupon"], photo_coupon: null }))).toEqual(["new", "coupon"]);
    expect(mustRetake(row({ ...app, photo_seal_top: null }))).toEqual(["seal_top"]);
  });
  it("asks for the old meter photo only when there was an old meter", () => {
    const app = { source: "app", work_task: "w" } as Partial<ReviewRow>;
    expect(mustRetake(row(app))).toEqual([]);
    expect(mustRetake(row({ ...app, old_serial: "123" }))).toEqual(["old"]);
  });
});
