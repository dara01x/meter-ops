import { supabase } from "./supabase";

// Start and stop work in the field (phase 13). The time is the server's; the location is the phone's.

export type Fix = { lat: number; lng: number; acc: number };
export type WorkSession = {
  id: string; task_id: string; supervisor_id: string; started_at: string;
  start_lat: number | null; start_lng: number | null; start_accuracy: number | null;
  stopped_at: string | null; stop_kind: "break" | "finish" | null;
  stop_lat: number | null; stop_lng: number | null; stop_accuracy: number | null;
  sent_late: boolean; // phase 16: the start or stop reached the database late (it was sent from the phone's outbox)
  start_received_at?: string | null; stop_received_at?: string | null; // when each reached the database
};
export type WorkError = "notYours" | "notStartable" | "notToday" | "otherOpen" | "alreadyStopped" | "gone" | "network" | "unknown";

const COLS = "id, task_id, supervisor_id, started_at, start_lat, start_lng, start_accuracy, stopped_at, stop_kind, stop_lat, stop_lng, stop_accuracy, sent_late, start_received_at, stop_received_at";

function workError(e: unknown): WorkError {
  const m = String((e as { message?: string })?.message ?? e);
  const code = (e as { code?: string })?.code;
  if (m.includes("not yours")) return "notYours";
  if (m.includes("cannot be started")) return "notStartable";
  if (m.includes("not for today")) return "notToday";
  if (m.includes("Stop the work you started first") || (code === "23505" && m.includes("one_open"))) return "otherOpen";
  if (m.includes("already stopped")) return "alreadyStopped";
  if (/fetch|network|Failed/i.test(m)) return "network";
  return "unknown";
}
export class WorkFailed extends Error { constructor(public kind: WorkError) { super(kind); } }

/**
 * Start work on a task. The id is made here, so sending it again never makes a second session.
 * `at` is when the button was pressed on the phone; from the outbox it is earlier than now, and the database
 * works out how late it is from the phone's clock at sending (`phone_start_sent_at`).
 */
export async function startWork(taskId: string, fix: Fix | null, id: string = crypto.randomUUID(), at: string = new Date().toISOString()): Promise<string> {
  const { error } = await supabase.from("work_sessions").insert({
    id, task_id: taskId, start_lat: fix?.lat ?? null, start_lng: fix?.lng ?? null, start_accuracy: fix ? Math.round(fix.acc) : null,
    phone_started_at: at, phone_start_sent_at: new Date().toISOString(),
  });
  if (error) throw new WorkFailed(workError(error));
  return id;
}

/** Stop the open session: a break (the task stays in progress) or finished (the task becomes done). */
export async function stopWork(id: string, kind: "break" | "finish", fix: Fix | null, at: string = new Date().toISOString()): Promise<void> {
  const { data, error } = await supabase.from("work_sessions").update({
    stop_kind: kind, stop_lat: fix?.lat ?? null, stop_lng: fix?.lng ?? null, stop_accuracy: fix ? Math.round(fix.acc) : null,
    phone_stopped_at: at, phone_stop_sent_at: new Date().toISOString(),
  }).eq("id", id).select("id");
  if (error) throw new WorkFailed(workError(error));
  if (!data?.length) {
    // Nothing changed: either this stop already arrived (a resend, fine) or the start never reached the database.
    const { data: s } = await supabase.from("work_sessions").select("stopped_at").eq("id", id).maybeSingle();
    if (!(s as { stopped_at: string | null } | null)?.stopped_at) throw new WorkFailed("gone");
  }
}

/** Every session of these tasks, oldest first. */
export async function listSessions(taskIds: string[]): Promise<WorkSession[]> {
  if (!taskIds.length) return [];
  const { data, error } = await supabase.from("work_sessions").select(COLS).in("task_id", taskIds).order("started_at");
  if (error) throw error;
  return data as WorkSession[];
}

/** The work this person has started and not stopped (at most one). */
export async function myOpenSession(userId: string): Promise<WorkSession | null> {
  const { data, error } = await supabase.from("work_sessions").select(COLS).eq("supervisor_id", userId).is("stopped_at", null).maybeSingle();
  if (error) throw error;
  return (data as WorkSession) ?? null;
}

/** Minutes worked in these sessions (an open one counts up to now). */
export function workedMinutes(sessions: WorkSession[], now = Date.now()): number {
  return Math.floor(sessions.reduce((a, s) => a + ((s.stopped_at ? Date.parse(s.stopped_at) : now) - Date.parse(s.started_at)), 0) / 60000);
}
