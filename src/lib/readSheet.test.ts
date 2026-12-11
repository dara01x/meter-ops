import { describe, expect, it } from "vitest";
import { colOf, numText, parseCsv, readSheet, sheetTable } from "./readSheet";
import { makeXlsx, crc32 } from "./xlsx";

// A zip with deflated parts, the way Excel saves (our writer only stores).
async function zipDeflate(files: [string, string][]): Promise<Uint8Array> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let off = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), raw = enc.encode(text), data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()), crc = crc32(raw);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(8, 8, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, n.length, true);
    parts.push(new Uint8Array(h.buffer), n, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(10, 8, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + data.length;
  }
  const size = central.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

describe("reading a spreadsheet", () => {
  it("knows column letters and writes numbers out in full", () => {
    expect(colOf("A1")).toBe(0); expect(colOf("AB7")).toBe(27);
    expect(numText("1.4566875870E10")).toBe("14566875870"); expect(numText("12.5")).toBe("12.5");
  });

  it("reads our own .xlsx back (meter numbers keep every digit)", async () => {
    const t = await readSheet(makeXlsx([{ name: "R", rows: [["MeterNo", "Result"], ["014566875870", "Success"], [14566875102, "Failed"]] }]));
    expect(t).toEqual([["MeterNo", "Result"], ["014566875870", "Success"], ["14566875102", "Failed"]]);
  });

  it("reads a deflated .xlsx with shared strings, gaps and the first sheet only", async () => {
    const z = await zipDeflate([
      ["xl/workbook.xml", '<workbook><sheets><sheet name="Res" sheetId="1" r:id="rId3"/><sheet name="B" sheetId="2" r:id="rId1"/></sheets></workbook>'],
      ["xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId3" Target="/xl/worksheets/sheet2.xml"/></Relationships>'],
      ["xl/sharedStrings.xml", '<sst><si><t>Meter</t></si><si><r><t>Res</t></r><r><t xml:space="preserve">ult</t></r></si><si><t>تم &amp; نجح</t></si></sst>'],
      ["xl/worksheets/sheet1.xml", '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>'],
      ["xl/worksheets/sheet2.xml", '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="A3"><v>1.4566875870E10</v></c><c r="C3" t="s"><v>2</v></c></row></sheetData></worksheet>'],
    ]);
    expect(await readSheet(new Blob([z]))).toEqual([["Meter", "", "Result"], [], ["14566875870", "", "تم & نجح"]]);
  });

  it("refuses an old .xls", async () => {
    await expect(readSheet(new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0])]))).rejects.toThrow("old-xls");
  });

  it("reads CSV: quotes, semicolons, a BOM, Windows line ends", async () => {
    expect(parseCsv('﻿a;b;c\r\n"1;2";"say ""hi""";\r\n')).toEqual([["a", "b", "c"], ["1;2", 'say "hi"', ""]]);
    expect(await readSheet(new Blob(["MeterNo,Result\n123,OK\n\n"]))).toEqual([["MeterNo", "Result"], ["123", "OK"]]);
  });

  it("reads a sheet with cells that have no reference", () => {
    expect(sheetTable('<row><c t="inlineStr"><is><t>a</t></is></c><c><v>2</v></c></row>', [])).toEqual([["a", "2"]]);
  });
});
