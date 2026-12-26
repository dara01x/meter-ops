import { readAll, supabase } from "./supabase";

// The planner's installation tasks (phase 9). Screens call these, never Supabase directly.

export type Priority = "normal" | "high" | "urgent";
export type TaskStatus = "waiting" | "assigned" | "in_progress" | "done" | "cancelled";
export type Task = {
  id: string; code: string; task_date: string; area: string; feeder_id: number; target: number;
  priority: Priority; notes: string | null; status: TaskStatus; cancel_reason: string | null;
  created_by: string | null; created_at: string; transformer_ids: number[];
  supervisor_id: string | null; team_id: number | null;
};
export type TaskEvent = { id: number; action: "create" | "edit" | "add_transformer" | "remove_transformer" | "cancel" | "assign" | "unassign" | "start" | "stop" | "finish"; field: string | null; old_value: string | null; new_value: string | null; changed_by: string | null; created_at: string };
export type Option = { id: number; value: string; feeder_id: number | null };
export type TaskInput = { id: string | null; task_date: string; area: string; feeder_id: number; target: number; priority: Priority; notes: string; transformer_ids: number[] };

const COLS = "id, code, task_date, area, feeder_id, target, priority, notes, status, cancel_reason, created_by, created_at, supervisor_id, team_id, task_transformers(transformer_id)";

/** Tasks between two days (YYYY-MM-DD, both included), newest day last. */
export async function listTasks(from: string, to: string): Promise<Task[]> {
  const { data, error } = await supabase.from("tasks").select(COLS).gte("task_date", from).lte("task_date", to)
    .order("task_date").order("code");
  if (error) throw error;
  return (data ?? []).map((r) => {
    const { task_transformers, ...rest } = r as unknown as Omit<Task, "transformer_ids"> & { task_transformers: { transformer_id: number }[] };
    return { ...rest, transformer_ids: task_transformers.map((x) => x.transformer_id) };
  });
}

/** This supervisor's tasks from earlier days that are not finished yet (still assigned or in progress). */
export async function listMyEarlierOpenTasks(userId: string, before: string): Promise<Task[]> {
  const { data, error } = await supabase.from("tasks").select(COLS).eq("supervisor_id", userId).lt("task_date", before)
    .in("status", ["assigned", "in_progress"]).order("task_date").order("code");
  if (error) throw error;
  return (data ?? []).map((r) => {
    const { task_transformers, ...rest } = r as unknown as Omit<Task, "transformer_ids"> & { task_transformers: { transformer_id: number }[] };
    return { ...rest, transformer_ids: task_transformers.map((x) => x.transformer_id) };
  });
}

/** Feeders and transformers offered in the form (shown items of the Lists). */
export async function listNetworkOptions(): Promise<{ feeders: Option[]; transformers: Option[]; teams: Option[]; all: Map<number, string> }> {
  const data = await readAll((a, b) => supabase.from("lookup_options").select("id, kind, value, feeder_id, active").in("kind", ["feeder", "transformer", "team"]).order("value").order("id").range(a, b));
  const rows = data as unknown as (Option & { kind: string; active: boolean })[];
  return {
    feeders: rows.filter((r) => r.kind === "feeder" && r.active),
    transformers: rows.filter((r) => r.kind === "transformer" && r.active),
    teams: rows.filter((r) => r.kind === "team" && r.active),
    all: new Map(rows.map((r) => [r.id, r.value])),
  };
}

/** Create (id null) or change a task and its transformers in one step. Returns the task number. */
export async function saveTask(t: TaskInput): Promise<string> {
  const { data, error } = await supabase.rpc("save_task", {
    p_id: t.id, p_date: t.task_date, p_area: t.area.trim(), p_feeder: t.feeder_id, p_target: t.target,
    p_priority: t.priority, p_notes: t.notes, p_transformers: t.transformer_ids,
  });
  if (error) throw error;
  return data as string;
}

export async function cancelTask(id: string, reason: string): Promise<void> {
  const { error } = await supabase.from("tasks").update({ status: "cancelled", cancel_reason: reason.trim() }).eq("id", id);
  if (error) throw error;
}

export async function taskHistory(id: string): Promise<TaskEvent[]> {
  const { data, error } = await supabase.from("task_events").select("id, action, field, old_value, new_value, changed_by, created_at")
    .eq("task_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(40);
  if (error) throw error;
  return data as TaskEvent[];
}

export type Supervisor = { id: string; full_name: string; team: string | null };

/** Active field supervisors (the people a task can be given to). */
export async function listSupervisors(): Promise<Supervisor[]> {
  const { data, error } = await supabase.from("profiles").select("id, full_name, team").eq("role", "supervisor").eq("active", true).order("full_name");
  if (error) throw error;
  return data as Supervisor[];
}

/** A task's id from its number (the save returns the number). */
export async function taskIdByCode(code: string): Promise<string> {
  const { data, error } = await supabase.from("tasks").select("id").eq("code", code).single();
  if (error) throw error;
  return (data as { id: string }).id;
}

/** Give a task to a supervisor (the team follows), or take it back (null). */
export async function assignTask(id: string, supervisorId: string | null): Promise<void> {
  const { error } = await supabase.from("tasks").update({ supervisor_id: supervisorId }).eq("id", id);
  if (error) throw error;
}

/** Meters sent for a task from the full app (the same number the supervisor sees on the task), and when the last one was sent. */
export type Progress = { installed: number; last: string | null };
/** The count per task id; a task with no meters yet is not in the map. For the people who read all tasks. */
export async function taskProgress(ids: string[]): Promise<Map<string, Progress>> {
  const out = new Map<string, Progress>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await supabase.rpc("task_progress", { p_tasks: ids.slice(i, i + 500) });
    if (error) throw error;
    for (const r of (data ?? []) as { task_id: string; installed: number; last_at: string | null }[]) out.set(r.task_id, { installed: r.installed, last: r.last_at });
  }
  return out;
}
/** A task that was given to someone: it shows "1 / 20". A waiting or cancelled one shows only its target. */
export const isCounted = (x: Pick<Task, "status">) => x.status === "assigned" || x.status === "in_progress" || x.status === "done";
/** Installed and wanted meters of several tasks together. */
export function sumProgress(xs: Pick<Task, "id" | "target">[], p: Map<string, Progress>): { installed: number; target: number } {
  return xs.reduce((a, x) => ({ installed: a.installed + (p.get(x.id)?.installed ?? 0), target: a.target + x.target }), { installed: 0, target: 0 });
}
