import { describe, expect, it } from "vitest";
import { unpack } from "@/data/map";
import { buildModel, hull, parseSel, parseView, viewKey } from "./mapModel";

describe("the map's packed points", () => {
  const packed = {
    base: [33, 44] as [number, number],
    feeders: [[95, "01", "01 - الشهيد"]] as [number, string, string][],
    transformers: { id: [131], f: [95], code: ["T 01-01"], y: [731800], x: [654000] },
    // ids 10, 11, 15 on transformer 131; positions as differences from the row before
    customers: { id: [10, 1, 4], t: [131, 0, 0], y: [750000, 10, -5], x: [650000, 20, 0], k: "rer" },
  };
  it("adds the differences back up", () => {
    const d = unpack(packed);
    expect(Array.from(d.cu.id)).toEqual([10, 11, 15]);
    expect(Array.from(d.cu.tr)).toEqual([131, 131, 131]);
    expect(d.cu.lat[1]).toBeCloseTo(33.75001, 6);
    expect(d.cu.lng[2]).toBeCloseTo(44.65002, 6);
    expect(Array.from(d.cu.regular)).toEqual([1, 0, 1]);
    expect(d.tr.lat[0]).toBeCloseTo(33.7318, 6);
  });
  it("joins installed meters to their customer and counts them", () => {
    const m = buildModel(unpack(packed), [{ id: "a", code: "INS-0001", status: "approved", lat: 33.75, lng: 44.65, customerId: 11, at: "2026-12-08T10:00:00Z" }]);
    expect(Array.from(m.status)).toEqual([0, 1, 0]);
    expect(m.byFeeder.get(95)?.transformers).toBe(1);
    expect(m.bounds[0]).toBeCloseTo(44.65, 4);
  });
});

describe("map helpers", () => {
  it("outlines points with their convex hull", () => {
    expect(hull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0.5]])).toEqual([[0, 0], [2, 0], [2, 2], [0, 2]]);
  });
  it("reads the choice and the view from the address, refusing anything else", () => {
    expect(parseSel("t:131")).toEqual({ kind: "t", id: 131 });
    expect(parseSel("i:2f0c1b0e-1111-4c2d-9e3f-0123456789ab")).toEqual({ kind: "i", id: "2f0c1b0e-1111-4c2d-9e3f-0123456789ab" });
    expect(parseSel("t:abc")).toBeNull();
    expect(parseSel("x:1")).toBeNull();
    expect(parseView(viewKey(33.7472, 44.6561, 14.5))).toEqual({ lat: 33.7472, lng: 44.6561, zoom: 14.5 });
    expect(parseView("99,1,2")).toBeNull();
  });
});
