import type { ReadyMeter, FileMeter } from "@/data/hexing";
import { fold, latin } from "@/pages/review/reviewModel";

export type ReadyFilters = { range: "7d" | "30d" | "all"; team: string; type: string; q: string };

/** The ready meters the filters let through (the database already sorts them, oldest accepted first). */
export function readyShown(rows: ReadyMeter[], f: ReadyFilters, now = Date.now()): ReadyMeter[] {
  const since = f.range === "all" ? 0 : now - (f.range === "7d" ? 7 : 30) * 86_400_000;
  const words = fold(latin(f.q)).split(" ").filter(Boolean);
  return rows.filter((r) => {
    if (f.team && r.team !== f.team) return false;
    if (f.type && r.meter_type !== f.type) return false;
    if (since && (!r.reviewed_at || Date.parse(r.reviewed_at) < since)) return false;
    if (words.length) {
      const hay = fold(latin([r.customer_name, r.customer_account, r.new_serial, r.task_id].filter(Boolean).join(" ")));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/** What the make dialog warns about before sending (the server checks again). */
export function precheck(rows: ReadyMeter[]): { teams: [string, number][]; changed: string[]; noSerial: string[]; repeated: string[] } {
  const teams = new Map<string, number>(), seen = new Map<string, number>();
  for (const r of rows) {
    teams.set(r.team, (teams.get(r.team) ?? 0) + 1);
    const s = (r.new_serial ?? "").trim();
    if (s) seen.set(s, (seen.get(s) ?? 0) + 1);
  }
  return {
    teams: [...teams].sort((a, b) => a[0].localeCompare(b[0])),
    changed: rows.filter((r) => r.changed_from).map((r) => r.task_id),
    noSerial: rows.filter((r) => !(r.new_serial ?? "").trim()).map((r) => r.task_id),
    repeated: [...seen].filter(([, n]) => n > 1).map(([s]) => s),
  };
}

/** Meters per team in a file. */
export function teamCounts(meters: FileMeter[]): [string, number][] {
  const m = new Map<string, number>();
  for (const x of meters) m.set(x.team, (m.get(x.team) ?? 0) + 1);
  return [...m].sort((a, b) => a[0].localeCompare(b[0]));
}

// ── HEXING's result file (phase 22) ──────────────────────────────────────────────────────────────

/** Which columns hold what. result "=ok" / "=bad": the file has no result column, every row is registered / refused. */
export type ColChoice = { meter: string; result: string; reason: string; ok: string[] };
export type ResultRow = { m: string; ok: boolean; msg?: string; raw: Record<string, string> };

/** The headings (first row that is not empty) and the rows under them. Empty or repeated headings get a name. */
export function splitTable(t: string[][]): { headers: string[]; data: string[][] } {
  const at = t.findIndex((r) => r.some((x) => x));
  if (at < 0) return { headers: [], data: [] };
  const width = Math.max(...t.slice(at).map((r) => r.length));
  const seen = new Map<string, number>();
  const headers = Array.from({ length: width }, (_, i) => {
    const h = (t[at][i] ?? "").trim() || `Column ${i + 1}`;
    const n = (seen.get(h) ?? 0) + 1; seen.set(h, n);
    return n > 1 ? `${h} (${n})` : h;
  });
  return { headers, data: t.slice(at + 1).filter((r) => r.some((x) => x)) };
}

/** A meter number as we store it: Latin digits, no spaces, no Excel ".0" or leading apostrophe. */
export const meterNo = (s: string) => latin(s).replace(/[\s‎‏']/g, "").replace(/\.0+$/, "");

const OK_WORDS = /^(success|successful|succeeded|ok|okay|registered|done|pass|passed|true|yes|y|1|نجح|ناجح|نجاح|تم|مسجل|سجل)$/i;

/** The values in the result column, most frequent first (at most 30). */
export function resultValues(headers: string[], data: string[][], col: string): [string, number][] {
  const i = headers.indexOf(col);
  if (i < 0) return [];
  const m = new Map<string, number>();
  for (const r of data) { const v = (r[i] ?? "").trim(); if (v) m.set(v, (m.get(v) ?? 0) + 1); }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 30);
}

/** Our first guess: by heading name, else the column that looks most like meter numbers. */
export function guessColumns(headers: string[], data: string[][]): ColChoice {
  const find = (re: RegExp) => headers.find((h) => re.test(h)) ?? "";
  let meter = find(/meter.?(no|num|number|serial|id|sn)|^serial|^meter$|عداد/i);
  if (!meter) {
    const score = headers.map((_, i) => data.slice(0, 200).filter((r) => /^\d{8,}$/.test(meterNo(r[i] ?? ""))).length);
    const best = score.indexOf(Math.max(0, ...score));
    if (score[best] > 0) meter = headers[best];
  }
  const result = find(/result|status|state|نتيجة|النتيجة|حالة|الحالة/i);
  const reason = find(/message|reason|error|remark|desc|comment|note|سبب|ملاحظ|خطأ|رسالة/i);
  const ok = result ? resultValues(headers, data, result).map(([v]) => v).filter((v) => OK_WORDS.test(v)) : [];
  return { meter, result, reason: reason === result ? "" : reason, ok };
}

/** A choice kept from last time still fits this file only if its columns are all here. */
export function choiceFits(c: ColChoice | null | undefined, headers: string[]): c is ColChoice {
  if (!c || !c.meter || !headers.includes(c.meter)) return false;
  if (c.result !== "=ok" && c.result !== "=bad" && !headers.includes(c.result)) return false;
  return !c.reason || headers.includes(c.reason);
}

/** The rows sent to the server: meter number, registered or not, HEXING's reason, and the row as it came. */
export function resultRows(headers: string[], data: string[][], c: ColChoice): ResultRow[] {
  const mi = headers.indexOf(c.meter), ri = headers.indexOf(c.result), ci = c.reason ? headers.indexOf(c.reason) : -1;
  const ok = new Set(c.ok);
  const out: ResultRow[] = [];
  for (const r of data) {
    const m = meterNo(r[mi] ?? "");
    if (!m) continue;
    const res = ri >= 0 ? (r[ri] ?? "").trim() : "";
    const good = c.result === "=ok" ? true : c.result === "=bad" ? false : ok.has(res);
    const why = ci >= 0 ? (r[ci] ?? "").trim() : "";
    const raw: Record<string, string> = {};
    headers.forEach((h, i) => { const v = (r[i] ?? "").trim(); if (v) raw[h] = v.slice(0, 200); });
    out.push({ m, ok: good, msg: good ? undefined : why || res || undefined, raw });
  }
  return out;
}
