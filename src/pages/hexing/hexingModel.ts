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
