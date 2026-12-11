import type { Fix, WorkSession } from "@/data/work";
import type { Task } from "@/data/tasks";

// Pure helpers for the offline outbox (phase 16): no database, no browser, so they are easy to test.

export type OutKind = "start" | "stop" | "meter" | "fix";
export type OutState = "wait" | "bad";
/** The part of an outbox item the screens need to show the work that is still on the phone. */
export type OutLite = {
  id: string; kind: OutKind; state: OutState; at: string; taskId: string;
  start?: { sessionId: string; fix: Fix | null };
  stop?: { sessionId: string; stopKind: "break" | "finish"; fix: Fix | null };
};

const blank = (id: string, taskId: string, userId: string, at: string, fix: Fix | null): WorkSession => ({
  id, task_id: taskId, supervisor_id: userId, started_at: at,
  start_lat: fix?.lat ?? null, start_lng: fix?.lng ?? null, start_accuracy: fix ? Math.round(fix.acc) : null,
  stopped_at: null, stop_kind: null, stop_lat: null, stop_lng: null, stop_accuracy: null, sent_late: false,
});

/**
 * The tasks and sessions as they are on the phone: what the database last said, plus the starts and stops
 * still waiting in the outbox. A start or stop that was refused ("needs a fix") never happened, so it is left out.
 */
export function applyOutbox(tasks: Task[], sessions: WorkSession[], items: OutLite[], userId: string): { tasks: Task[]; sessions: WorkSession[] } {
  const waiting = items.filter((i) => i.state === "wait" && (i.kind === "start" || i.kind === "stop"));
  if (!waiting.length) return { tasks, sessions };
  const list = sessions.map((s) => ({ ...s }));
  const status = new Map<string, Task["status"]>();
  for (const it of waiting) {
    if (it.kind === "start" && it.start) {
      if (!list.some((s) => s.id === it.start!.sessionId)) list.push(blank(it.start.sessionId, it.taskId, userId, it.at, it.start.fix));
      const t = tasks.find((x) => x.id === it.taskId);
      if (t && (status.get(it.taskId) ?? t.status) === "assigned") status.set(it.taskId, "in_progress");
    }
    if (it.kind === "stop" && it.stop) {
      const s = list.find((x) => x.id === it.stop!.sessionId);
      if (!s || s.stopped_at) continue;
      s.stopped_at = it.at; s.stop_kind = it.stop.stopKind;
      s.stop_lat = it.stop.fix?.lat ?? null; s.stop_lng = it.stop.fix?.lng ?? null; s.stop_accuracy = it.stop.fix ? Math.round(it.stop.fix.acc) : null;
      if (it.stop.stopKind === "finish") status.set(s.task_id, "done");
    }
  }
  list.sort((a, b) => a.started_at.localeCompare(b.started_at));
  return { tasks: tasks.map((t) => (status.has(t.id) ? { ...t, status: status.get(t.id)! } : t)), sessions: list };
}

/* ---------- the area's customers, kept on the phone ---------- */

export type AreaCustomer = {
  id: number; name: string | null; account_no: string | null; meter_no: string | null; kind: "regular" | "encroachment";
  category: string | null; lat: number; lng: number; installed: string | null;
};

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.round(Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180)));

/** The customers nearest to a point, nearest first (the same answer the database gives online). */
export function nearestCustomers(list: AreaCustomer[], at: { lat: number; lng: number }, limit = 8): (AreaCustomer & { distance_m: number })[] {
  return list.map((c) => ({ ...c, distance_m: metres(at, c) })).sort((a, b) => a.distance_m - b.distance_m).slice(0, limit);
}

/** Arabic letters and digits folded the way the database folds them, so a search finds the same customers. */
export const fold = (s: string) =>
  s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ا").replace(/ة/g, "ه").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** Customers whose name, account or old meter number contain every word typed (at most 20). */
export function findCustomers(list: AreaCustomer[], q: string, at: { lat: number; lng: number } | null): (AreaCustomer & { distance_m: number | null })[] {
  const words = fold(q.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return list
    .filter((c) => { const key = fold(`${c.name ?? ""} ${c.account_no ?? ""} ${c.meter_no ?? ""}`); return words.every((w) => key.includes(w)); })
    .slice(0, 20).map((c) => ({ ...c, distance_m: at ? metres(at, c) : null }));
}
