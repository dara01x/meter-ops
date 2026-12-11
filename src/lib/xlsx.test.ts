import { describe, expect, it } from "vitest";
import { cellRef, crc32, zipStore } from "./xlsx";
import { fileName, sheetRows, HEXING_COLUMNS, type FileDetail } from "@/data/hexing";

describe("xlsx", () => {
  it("names cells like Excel", () => {
    expect(cellRef(0, 0)).toBe("A1");
    expect(cellRef(25, 1)).toBe("Z2");
    expect(cellRef(26, 9)).toBe("AA10");
  });
  it("computes the zip checksum", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes a zip with an end record", () => {
    const z = zipStore([["a.txt", new TextEncoder().encode("hi")]]);
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint32(z.length - 22, true)).toBe(0x06054b50);
  });
});

describe("HEXING file", () => {
  const f: FileDetail = {
    id: "x", code: "HX-0003", made_at: "2026-12-11T22:30:00Z", made_by: null, meter_count: 2, status: "waiting",
    cancelled_by: null, cancelled_at: null, cancel_reason: null,
    meters: [
      { installation_id: "b", team: "Team 01", state: "same", result: null, message: null, row: { installation_no: "INS-0002", meter_no: "0145", meter_type: "three_phase", latitude: 33.7 } },
      { installation_id: "a", team: "Team 01", state: "same", result: null, message: null, row: { installation_no: "INS-0001", meter_no: "14566876232", meter_type: "single_phase" } },
    ],
    imports: [],
  };
  it("names the file by its Iraq day", () => expect(fileName(f)).toBe("HEXING-HX-0003-2026-12-12.xlsx"));
  it("puts headings first, rows by installation number, meter numbers as text", () => {
    const r = sheetRows(f);
    expect(r[0]).toEqual(HEXING_COLUMNS.map(([, h]) => h));
    expect(r[1][0]).toBe("14566876232");
    expect(r[1][1]).toBe("Single");
    expect(r[2][0]).toBe("0145");
    expect(r[2][7]).toBe(33.7);
  });
});
