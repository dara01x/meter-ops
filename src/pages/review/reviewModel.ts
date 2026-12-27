import type { Flag, FlagKind, ReviewRow } from "@/data/review";

// Pure helpers for the office review: tabs, filters, counts, the checks list. No database, no screen.

export type Tab = "pending" | "returned" | "approved" | "all";
/** "dates" = the From and To days the user picked (Iraq days, both included; one may be empty). */
export type Range = "7d" | "30d" | "all" | "dates";
/** by = the supervisor who sent it, feeder = a key from feederGroups, kind = encroachment or normal, note = only with a note (Omed, 2026-12-26/27). */
export type Filters = { tab: Tab; team: string; type: string; range: Range; warnOnly: boolean; q: string; by: string; feeder: string; kind: "" | "enc" | "normal"; note: boolean; from: string; to: string };
/** The state shown for a record: a returned record that was fixed and sent again is "again" while it waits. */
export type RowState = "pending" | "again" | "returned" | "approved";

export const stateOf = (r: ReviewRow): RowState => (r.status === "pending" && r.resent_at ? "again" : r.status);

export const fold = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
export const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

/** The feeder is typed by hand on mini form records, so one feeder has many spellings (01 - الشهيد, الشهيد ٠١, شهيد١). Its name without ال, and its numbers. */
function feederParts(v: string): { name: string; nums: number[] } {
  const x = fold(latin(v).replace(/[\u0640\u064B-\u0652]/g, "").replace(/ی/g, "ي").replace(/ک/g, "ك"));
  const nums = [...new Set((x.match(/\d+/g) ?? []).map(Number))].sort((a, b) => a - b);
  return { name: x.replace(/[^\p{L}]+/gu, " ").trim().split(" ").map((w) => w.replace(/^ال(?=..)/, "")).join(" "), nums };
}
/** The feeders in these records, each once with its most used spelling, and every spelling's group. A spelling with fewer numbers
 *  (شهيد, or حي العمال 1 for 04 - حي العمال 1) joins the one feeder of that name that has them all; when two fit, it stays alone. */
export function feederGroups(rows: Pick<ReviewRow, "feeder">[]): { options: { key: string; label: string }[]; keyOf: Map<string, string> } {
  const used = new Map<string, number>(), byName = new Map<string, number[][]>(), keyOf = new Map<string, string>(), best = new Map<string, string>();
  for (const r of rows) if (r.feeder?.trim()) used.set(r.feeder, (used.get(r.feeder) ?? 0) + 1);
  const spellings = [...used].sort((a, b) => b[1] - a[1]).map(([text]) => ({ text, ...feederParts(text) }));
  for (const s of spellings) byName.set(s.name, [...(byName.get(s.name) ?? []), s.nums]);
  const inside = (a: number[], b: number[]) => a.every((n) => b.includes(n));
  for (const s of spellings) {
    const all = byName.get(s.name)!, full = all.filter((n) => !all.some((m) => m.length > n.length && inside(n, m)));
    const fits = new Set(full.filter((n) => inside(s.nums, n)).map((n) => n.join("+")));
    const key = `${s.name}|${fits.size === 1 ? [...fits][0] : s.nums.join("+")}`;
    keyOf.set(s.text, key);
    if (!best.has(key)) best.set(key, s.text.trim());
  }
  return { options: [...best].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, "ar")), keyOf };
}
export const hasNote = (r: Pick<ReviewRow, "notes">) => !!r.notes?.trim();

const inTab = (r: ReviewRow, tab: Tab) => tab === "all" || (tab === "pending" ? r.status === "pending" : r.status === tab);

/** Filters by everything except the tab (so the tab counts follow the other filters). */
function withoutTab(rows: ReviewRow[], f: Filters, now = Date.now()): ReviewRow[] {
  const picked = f.range === "dates", day = (d: string) => Date.parse(`${d}T00:00:00+03:00`);
  const since = picked ? (f.from ? day(f.from) : 0) : f.range === "all" ? 0 : now - (f.range === "7d" ? 7 : 30) * 86_400_000;
  const before = picked && f.to ? day(f.to) + 86_400_000 : Infinity;
  const words = fold(latin(f.q)).split(" ").filter(Boolean);
  const feeders = f.feeder ? feederGroups(rows).keyOf : null;
  return rows.filter((r) => {
    if (f.team && r.team !== f.team) return false;
    if (f.type && r.meter_type !== f.type) return false;
    const sent = Date.parse(r.submitted_at);
    if ((since && sent < since) || sent >= before) return false;
    if (f.warnOnly && !r.checks.length) return false;
    if (f.by && r.submitted_by !== f.by) return false;
    if (feeders && feeders.get(r.feeder) !== f.feeder) return false;
    if (f.kind && (f.kind === "enc") !== r.is_encroachment) return false;
    if (f.note && !hasNote(r)) return false;
    if (words.length) {
      const hay = fold(latin([r.customer_name, r.customer_account, r.new_serial, r.old_serial, r.task_id, r.technician, r.transformer, r.area].filter(Boolean).join(" ")));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

export function tabCounts(rows: ReviewRow[], f: Filters, now = Date.now()): Record<Tab, number> {
  const x = withoutTab(rows, f, now);
  return { pending: x.filter((r) => r.status === "pending").length, returned: x.filter((r) => r.status === "returned").length, approved: x.filter((r) => r.status === "approved").length, all: x.length };
}

/** The numbers on the three buttons: what each would show in this tab, with the other filters as they are. */
export function buttonCounts(rows: ReviewRow[], f: Filters, now = Date.now()): { enc: number; normal: number; note: number } {
  const kinds = withoutTab(rows, { ...f, kind: "" }, now).filter((r) => inTab(r, f.tab));
  const enc = kinds.filter((r) => r.is_encroachment).length;
  return { enc, normal: kinds.length - enc, note: withoutTab(rows, { ...f, note: true }, now).filter((r) => inTab(r, f.tab)).length };
}

/** The rows of the chosen tab: waiting ones oldest first (they are waiting longest), the rest newest first. */
export function shownRows(rows: ReviewRow[], f: Filters, now = Date.now()): ReviewRow[] {
  const x = withoutTab(rows, f, now).filter((r) => inTab(r, f.tab));
  const key = (r: ReviewRow) => Date.parse(r.resent_at ?? r.submitted_at);
  return f.tab === "pending" ? x.sort((a, b) => key(a) - key(b)) : x.sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at));
}

/** The record to open after this one leaves the list (or the next/previous one when browsing). */
export function neighbour(list: { id: string }[], id: string, step: 1 | -1): string | null {
  const i = list.findIndex((r) => r.id === id);
  if (i < 0) return list[0]?.id ?? null;
  return list[i + step]?.id ?? null;
}
/** After accepting or returning, the next record, or the one before when it was the last. */
export function afterAction(list: { id: string }[], id: string): string | null {
  return neighbour(list, id, 1) ?? neighbour(list, id, -1);
}

/** Every check that applies to a record, each with its warning if the database found one. */
export const CHECK_KINDS_MINI: FlagKind[] = ["serial", "account", "far", "gps", "other", "hour"];
export const CHECK_KINDS_APP: FlagKind[] = [...CHECK_KINDS_MINI, "late", "work", "area"];
export function checkList(r: Pick<ReviewRow, "checks" | "source">): { kind: FlagKind; flag: Flag | null }[] {
  const kinds = r.source === "app" ? CHECK_KINDS_APP : CHECK_KINDS_MINI;
  return kinds.map((kind) => ({ kind, flag: r.checks.find((c) => c.k === kind) ?? null }));
}

/** The photos a record has, in the order the reviewer sees them (the old meter only when there is one). */
/** The photos the supervisor must take when fixing a returned record: the ones asked for, and on an app record any needed one
 *  that is missing (the office may have deleted it; the database refuses the fix without it). */
export function mustRetake(r: ReviewRow): ReturnType<typeof photoPaths>[number]["key"][] {
  const gone = r.work_task ? photoPaths(r).filter((p) => !p.path && (p.key !== "old" || !!r.old_serial)).map((p) => p.key) : [];
  return [...new Set([...(r.retake_photos ?? []), ...gone])];
}
export function photoPaths(r: ReviewRow): { key: "old" | "new" | "final" | "seal_bottom" | "seal_top" | "coupon"; path: string | null }[] {
  return [
    { key: "old", path: r.photo_old }, { key: "new", path: r.photo_new }, { key: "final", path: r.photo_final },
    { key: "seal_bottom", path: r.photo_seal_bottom }, { key: "seal_top", path: r.photo_seal_top }, { key: "coupon", path: r.photo_coupon },
  ];
}
