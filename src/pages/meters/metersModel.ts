import type { ControlMeter, HexingState } from "@/data/control";
import { fold, latin } from "@/pages/review/reviewModel";
import { meterNo, resultValues } from "@/pages/hexing/hexingModel";

export type MeterFilters = {
  team: string; feeder: string; hexing: "" | HexingState; comm: "" | "yes" | "no" | "none"; issue: "" | "open" | "none"; old: "" | "yes"; q: string;
};
export const NO_FILTERS: MeterFilters = { team: "", feeder: "", hexing: "", comm: "", issue: "", old: "", q: "" };

/** The meters the filters let through (the database sorts them, newest accepted first). */
export function metersShown(rows: ControlMeter[], f: MeterFilters): ControlMeter[] {
  const words = fold(latin(f.q)).split(" ").filter(Boolean);
  return rows.filter((r) => {
    if (f.team && r.team !== f.team) return false;
    if (f.feeder && (r.feeder ?? "") !== f.feeder) return false;
    if (f.hexing && r.hexing !== f.hexing) return false;
    if (f.comm === "yes" && r.comm !== true) return false;
    if (f.comm === "no" && r.comm !== false) return false;
    if (f.comm === "none" && r.comm !== null) return false;
    if (f.issue === "open" && !r.issue_id) return false;
    if (f.issue === "none" && r.issue_id) return false;
    if (f.old === "yes" && !r.outdated) return false;
    if (words.length) {
      const hay = fold(latin([r.customer_name, r.customer_account, r.new_serial, r.task_id].filter(Boolean).join(" ")));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/** The six cards at the top. */
export function meterCounts(rows: ControlMeter[]) {
  let registered = 0, yes = 0, no = 0, issues = 0, old = 0;
  for (const r of rows) {
    if (r.hexing === "registered") registered++;
    if (r.comm === true) yes++;
    if (r.comm === false) no++;
    if (r.issue_id) issues++;
    if (r.outdated) old++;
  }
  return { all: rows.length, registered, yes, no, issues, old };
}

/** "accepted": as the database sends them (newest accepted first). "new" / "old": by last update. */
export type MeterSort = "accepted" | "new" | "old";
export function sortMeters(rows: ControlMeter[], sort: MeterSort): ControlMeter[] {
  if (sort === "accepted") return rows;
  const at = (r: ControlMeter) => (r.updated_at ? Date.parse(r.updated_at) : 0);
  return [...rows].sort((a, b) => (sort === "new" ? at(b) - at(a) : at(a) - at(b)) || a.task_id.localeCompare(b.task_id));
}

/** "3 days ago" / "قبل 3 أيام" (Western digits in both languages). */
export function ago(iso: string | null, lang: "ar" | "en", now = Date.now()): string {
  if (!iso) return "—";
  const sec = Math.round((Date.parse(iso) - now) / 1000);
  const abs = Math.abs(sec);
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] = abs < 60 ? [sec, "second"] : abs < 3600 ? [Math.round(sec / 60), "minute"]
    : abs < 86400 ? [Math.round(sec / 3600), "hour"] : [Math.round(sec / 86400), "day"];
  try {
    return new Intl.RelativeTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en", { numeric: "auto" }).format(n, unit);
  } catch { return `${Math.abs(n)} ${unit}`; }
}

/** Whole days the communication information has been waiting: since the last check, or since registration if never checked. */
export function staleDays(r: ControlMeter, now = Date.now()): number | null {
  const from = r.comm_at ?? (r.hexing === "registered" ? r.hexing_at : null);
  return from ? Math.floor((now - Date.parse(from)) / 86400000) : null;
}

// ── HEXING's communication report ────────────────────────────────────────────────────────────────

/** status "=ok" / "=bad": no status column, every row communicates / does not. seen: last-communication column or "". */
export type CommChoice = { meter: string; status: string; ok: string[]; seen: string };
export type CommRow = { m: string; ok: boolean; seen: string | null; raw: Record<string, string> };

const OK_COMM = /^(online|on\s?line|connected|communicating|communicate|comm\s?ok|ok|yes|y|true|1|success|normal|active|متصل|يتصل|نعم|فعال)$/i;

export function guessComm(headers: string[], data: string[][]): CommChoice {
  const find = (re: RegExp) => headers.find((h) => re.test(h)) ?? "";
  let meter = find(/meter.?(no|num|number|serial|id|sn|addr)|^serial|^meter$|عداد/i);
  if (!meter) {
    const score = headers.map((_, i) => data.slice(0, 200).filter((r) => /^\d{8,}$/.test(meterNo(r[i] ?? ""))).length);
    const best = score.indexOf(Math.max(0, ...score));
    if (score[best] > 0) meter = headers[best];
  }
  const seen = find(/last.?(comm|read|seen|contact|online|time|date)|lastcomm|آخر/i);
  const status = find(/online|status|state|comm|connect|اتصال|حالة|الحالة/i);
  const st = status && status !== seen && status !== meter ? status : "";
  const ok = st ? resultValues(headers, data, st).map(([v]) => v).filter((v) => OK_COMM.test(v)) : [];
  return { meter, status: st || "=ok", ok, seen: seen === meter ? "" : seen };
}

export function commFits(c: CommChoice | null | undefined, headers: string[]): c is CommChoice {
  if (!c || !c.meter || !headers.includes(c.meter)) return false;
  if (c.status !== "=ok" && c.status !== "=bad" && !headers.includes(c.status)) return false;
  return !c.seen || headers.includes(c.seen);
}

const pad = (n: number) => String(n).padStart(2, "0");
/** A last-communication time as written in the report → ISO time. Times without a zone are Iraq time (UTC+3). */
export function parseSeen(s: string): string | null {
  const v = latin(s).trim();
  if (!v) return null;
  if (/^\d+(\.\d+)?$/.test(v)) { // Excel's day number (from 1900), written in Iraq time
    const n = Number(v);
    if (n < 30000 || n > 80000) return null;
    return new Date(Math.round((n - 25569) * 86400000) - 3 * 3600000).toISOString();
  }
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  let y: string, mo: string, d: string;
  if (m) [y, mo, d] = [m[1], m[2], m[3]];
  else {
    m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!m) { const t = Date.parse(v); return /[zZ]|[+-]\d{2}:?\d{2}$/.test(v) && !Number.isNaN(t) ? new Date(t).toISOString() : null; }
    [d, mo, y] = [m[1], m[2], m[3]]; // day first, as in Iraq
  }
  const iso = `${y}-${pad(+mo)}-${pad(+d)}T${pad(+(m[4] ?? 0))}:${m[5] ?? "00"}:${m[6] ?? "00"}+03:00`;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function commRows(headers: string[], data: string[][], c: CommChoice): CommRow[] {
  const mi = headers.indexOf(c.meter), si = headers.indexOf(c.status), ti = c.seen ? headers.indexOf(c.seen) : -1;
  const ok = new Set(c.ok), out: CommRow[] = [];
  for (const r of data) {
    const m = meterNo(r[mi] ?? "");
    if (!m) continue;
    const good = c.status === "=ok" ? true : c.status === "=bad" ? false : ok.has((r[si] ?? "").trim());
    const raw: Record<string, string> = {};
    headers.forEach((h, i) => { const v = (r[i] ?? "").trim(); if (v) raw[h] = v.slice(0, 200); });
    out.push({ m, ok: good, seen: ti >= 0 ? parseSeen(r[ti] ?? "") : null, raw });
  }
  return out;
}

/** "3 days" / "3 أيام": the key and number for the right Arabic form. */
export function daysKey(n: number): ["mtDay1" | "mtDay2" | "mtDays3" | "mtDays11", string] {
  return [n === 1 ? "mtDay1" : n === 2 ? "mtDay2" : n <= 10 ? "mtDays3" : "mtDays11", String(n)];
}

/** How many meters a limit of `days` would mark outdated (the database's own rule, for the setting's preview). */
export function outdatedWith(rows: ControlMeter[], days: number, now = Date.now()): number {
  let n = 0;
  for (const r of rows) {
    if (r.hexing !== "registered") continue;
    const from = r.comm_at ?? r.hexing_at;
    if (from && now - Date.parse(from) > days * 86400000) n++;
  }
  return n;
}

/** The box to zoom the map to: [west, south, east, north]. Points more than 3 km from the middle of the group (a bad GPS
 *  fix) are left out of the zoom only, unless that would leave out half of them. */
export function fitBox(points: { latitude: number | null; longitude: number | null }[]): [number, number, number, number] | null {
  const all = points.filter((r) => r.latitude != null && r.longitude != null) as { latitude: number; longitude: number }[];
  if (!all.length) return null;
  const mid = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const lat0 = mid(all.map((r) => r.latitude)), lng0 = mid(all.map((r) => r.longitude));
  const km = (r: { latitude: number; longitude: number }) => Math.hypot((r.latitude - lat0) * 111, (r.longitude - lng0) * 111 * Math.cos((lat0 * Math.PI) / 180));
  const near = all.filter((r) => km(r) <= 3);
  const use = near.length * 2 >= all.length ? near : all;
  let w = 180, s = 90, e = -180, n = -90;
  for (const r of use) { w = Math.min(w, r.longitude); e = Math.max(e, r.longitude); s = Math.min(s, r.latitude); n = Math.max(n, r.latitude); }
  return [w, s, e, n];
}
