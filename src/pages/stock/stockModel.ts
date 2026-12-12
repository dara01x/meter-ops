import type { StockBatch, StockCheckRow, StockKind, StockMeter, StockStatus } from "@/data/stock";
import type { StringKey } from "@/i18n/strings";

// Pure helpers for the Stock page (phase 27): reading typed / pasted / Excel numbers, counts, filters, and the
// "needs attention" list. The database checks every number again before saving.

export const MAX_SERIALS = 3000;
const DAY = 86_400_000;
/** A meter with a team longer than this (days) and not installed needs attention. */
export const LONG_DAYS = 10;

/** Arabic and Persian digits → 0-9 (other characters kept). */
export const westDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

/**
 * Meter numbers from typed or pasted text: one per line (commas, spaces and tabs also separate), or a range
 * "from - to" of numbers of the same length. Repeats are dropped (first one kept). Anything that is not a number
 * is kept as typed so the check can show it as "not a meter number". tooMany: more than 3,000 numbers.
 */
export function parseSerials(text: string): { serials: string[]; tooMany: boolean } {
  const out = new Set<string>();
  let tooMany = false;
  const add = (s: string) => { if (out.size >= MAX_SERIALS) { tooMany = true; return; } out.add(s); };
  const src = westDigits(text).replace(/[–—−]/g, "-");
  const rest = src.replace(/(\d{5,20})\s*-\s*(\d{5,20})/g, (_, a: string, b: string) => {
    if (a.length !== b.length) { add(a); add(b); return " "; }
    const from = BigInt(a), to = BigInt(b);
    const [lo, hi] = from <= to ? [from, to] : [to, from];
    if (hi - lo >= BigInt(MAX_SERIALS)) { tooMany = true; return " "; }
    for (let n = lo; n <= hi; n++) add(n.toString().padStart(a.length, "0"));
    return " ";
  });
  for (const tok of rest.split(/[\s,;،]+/)) if (tok) add(tok);
  return { serials: [...out], tooMany };
}

/** The meter numbers in a sheet: the column with the most 5-20 digit values, every such cell in it. */
export function sheetSerials(table: string[][]): string[] {
  const isNum = (v: string | undefined) => !!v && /^\d{5,20}$/.test(westDigits(v.trim()));
  const width = Math.max(0, ...table.map((r) => r.length));
  let best = -1, bestN = 0;
  for (let c = 0; c < width; c++) {
    const n = table.reduce((s, r) => s + (isNum(r[c]) ? 1 : 0), 0);
    if (n > bestN) { best = c; bestN = n; }
  }
  if (best < 0) return [];
  return [...new Set(table.map((r) => r[best]).filter(isNum).map((v) => westDigits(v!.trim())))];
}

/** Iraq month (YYYY-MM) of a time. Iraq is UTC+3 all year. */
export const iraqMonth = (iso: string | number) => new Date((typeof iso === "number" ? iso : Date.parse(iso)) + 3 * 3600_000).toISOString().slice(0, 7);

export function stockCounts(rows: StockMeter[], batches: StockBatch[], now = Date.now()) {
  const c = { warehouse: 0, team: 0, installed: 0, damaged: 0, returned: 0, noRecord: 0 };
  for (const r of rows) {
    c[r.status]++;
    if (!r.in_stock) c.noRecord++;
  }
  const m = iraqMonth(now);
  for (const b of batches) if (b.kind === "return" && !b.undone_at && iraqMonth(b.at) === m) c.returned += b.meter_count;
  return c;
}

export type StockFilters = { status: StockStatus | ""; team: string; noRecord: boolean; q: string };
export const NO_STOCK_FILTERS: StockFilters = { status: "", team: "", noRecord: false, q: "" };

/** The team a meter belongs to now: its team, or the team that installed it. */
export const meterTeam = (r: StockMeter) => (r.status === "installed" ? r.inst_team ?? r.team : r.team);

export function stockShown(rows: StockMeter[], f: StockFilters): StockMeter[] {
  const q = westDigits(f.q.trim()).toLowerCase();
  return rows.filter((r) =>
    (!f.status || r.status === f.status) &&
    (!f.team || meterTeam(r) === f.team) &&
    (!f.noRecord || !r.in_stock) &&
    (!q || r.serial.includes(q) || (r.task_id ?? "").toLowerCase().includes(q) || (r.customer_name ?? "").toLowerCase().includes(q)));
}

export type Attention = { serial: string; kind: "other_team" | "no_record" | "long"; team: string | null; other: string | null; task: string | null; days: number };

/** For follow-up only: installed by another team than the one it was issued to, installed with no record, or with a team over 10 days. */
export function attention(rows: StockMeter[], now = Date.now()): Attention[] {
  const out: Attention[] = [];
  for (const r of rows) {
    if (!r.in_stock) out.push({ serial: r.serial, kind: "no_record", team: r.inst_team, other: null, task: r.task_id, days: 0 });
    else if (r.status === "installed" && r.issued_team && r.inst_team && r.issued_team !== r.inst_team)
      out.push({ serial: r.serial, kind: "other_team", team: r.issued_team, other: r.inst_team, task: r.task_id, days: 0 });
    else if (r.status === "team" && r.issued_at) {
      const days = Math.floor((now - Date.parse(r.issued_at)) / DAY);
      if (days > LONG_DAYS) out.push({ serial: r.serial, kind: "long", team: r.team, other: null, task: null, days });
    }
  }
  const order = { other_team: 0, no_record: 1, long: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || b.days - a.days || a.serial.localeCompare(b.serial));
}

/** Why a number cannot be moved, as a string key and its values. */
export function whyText(r: StockCheckRow): [StringKey, Record<string, string>] {
  switch (r.why) {
    case "bad_number": return ["skWhyBad", {}];
    case "exists": return ["skWhyExists", { s: r.cur_status ?? "" }];
    case "not_found": return ["skWhyNotFound", {}];
    case "installed": return ["skWhyInstalled", { task: r.task_id ?? "" }];
    case "damaged": return ["skWhyDamaged", {}];
    case "not_in_warehouse": return r.cur_status === "team" ? ["skWhyWithTeam", { team: r.cur_team ?? "" }] : ["skWhyNotWh", {}];
    case "not_with_team": return r.cur_status === "warehouse" ? ["skWhyInWh", {}] : ["skWhyNotTeam", {}];
    default: return ["skWhyBad", {}];
  }
}

/** The database's refusals → the screen's words (null: show the message as it is). */
const SERVER: Record<string, StringKey> = {
  "Only the admin and the planner record stock movements.": "skErrRole",
  "Three thousand meters at most in one movement.": "skTooMany",
  "Choose the team.": "skTeamPick",
  "Write the reason.": "skNeedReason",
  "Write why the movement is undone.": "skNeedReason",
  "No meter in the list can be moved.": "skNothing",
  "This movement was already undone.": "skErrUndone",
  "A meter of this movement moved since; undo the later movement first.": "skErrLater",
  "A meter of this movement is installed now.": "skErrInst",
};
export const serverKey = (msg: string): StringKey | null => SERVER[msg.trim()] ?? null;

/** Fill {name} values into a string. */
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

/** The icon of each kind of movement. */
export const KIND_ICON: Record<StockKind, string> = { receive: "download", issue: "send", return: "undo", damage: "alert" };
