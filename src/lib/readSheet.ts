// Read a spreadsheet in the browser (no library): the first sheet of an .xlsx, or a CSV file, as rows of text.
// Used for HEXING's result file (phase 22). Cells come back as text exactly as written, so long meter numbers
// keep every digit. An old .xls file is refused with "old-xls" (Excel can save it again as .xlsx).

export type Table = string[][];

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unxml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()]);
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

/** The files in a zip, by name. Deflated parts are opened with the browser's own decompressor. */
export async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let e = bytes.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not-zip");
  const count = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const out = new Map<string, Uint8Array>(), dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("bad-zip");
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const raw = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, raw);
    else if (method === 8) out.set(name, new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
    p += 46 + nl + xl + cl;
  }
  return out;
}

/** Column number of a cell reference: A1 → 0, AB7 → 27. */
export function colOf(ref: string): number {
  let n = 0;
  for (const ch of ref.toUpperCase()) { const c = ch.charCodeAt(0); if (c < 65 || c > 90) break; n = n * 26 + (c - 64); }
  return n - 1;
}

/** A number as Excel stored it, written out in full (1.4566875870E10 → 14566875870). */
export function numText(v: string): string {
  if (!/e/i.test(v)) return v;
  const n = Number(v);
  return Number.isFinite(n) && Number.isInteger(n) && Math.abs(n) < 1e21 ? BigInt(n).toString() : v;
}

const texts = (x: string) => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join("");

export function sheetTable(xml: string, shared: string[]): Table {
  const rows: Table = [];
  let next = 0;
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rn = Number(attr(rm[1], "r")) || next + 1;
    next = rn;
    const row: string[] = [];
    let col = 0;
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = cm[1], body = cm[2] ?? "", r = attr(a, "r"), t = attr(a, "t");
      if (r) col = colOf(r);
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let s = "";
      if (t === "s") s = shared[Number(v)] ?? "";
      else if (t === "inlineStr") s = texts(body);
      else if (t === "b") s = v === "1" ? "TRUE" : v === "0" ? "FALSE" : "";
      else if (v !== undefined) s = t === "str" || t === "e" || t === "d" ? unxml(v) : numText(unxml(v));
      row[col] = s.trim();
      col++;
    }
    rows[rn - 1] = Array.from(row, (x) => x ?? "");
  }
  return Array.from(rows, (r) => r ?? []);
}

async function readXlsx(bytes: Uint8Array): Promise<Table> {
  const z = await unzip(bytes), dec = new TextDecoder();
  const get = (n: string) => { const b = z.get(n); return b ? dec.decode(b) : null; };
  const shared = [...(get("xl/sharedStrings.xml") ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  let path = "xl/worksheets/sheet1.xml";
  const wb = get("xl/workbook.xml"), rels = get("xl/_rels/workbook.xml.rels");
  const first = wb?.match(/<sheet\b[^>]*>/)?.[0];
  const rid = first && (attr(first, "r:id") ?? first.match(/\b\w+:id="([^"]*)"/)?.[1]);
  if (rid && rels) {
    const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((x) => attr(x, "Id") === rid);
    const target = rel && attr(rel, "Target");
    if (target) path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const xml = get(path);
  if (xml === null) throw new Error("no-sheet");
  return sheetTable(xml, shared);
}

/** CSV text → rows. The separator (comma, semicolon or tab) is the one used most in the first line. */
export function parseCsv(text: string): Table {
  const s = text.replace(/^﻿/, "");
  const line = s.slice(0, s.search(/\r?\n|$/));
  const sep = [",", ";", "\t"].map((c) => [c, line.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: Table = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}

function decodeText(bytes: Uint8Array): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("windows-1256").decode(bytes); } // Arabic Windows, as old Excel saves CSV
}

/** Read an .xlsx or .csv file. Empty rows at the end are dropped. */
export async function readSheet(file: Blob): Promise<Table> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let t: Table;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) t = await readXlsx(bytes);
  else if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) throw new Error("old-xls");
  else t = parseCsv(decodeText(bytes));
  while (t.length && t[t.length - 1].every((x) => !x)) t.pop();
  return t;
}
