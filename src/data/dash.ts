import { supabase } from "./supabase";

// Dashboards (phase 28, migration 20261213000000_dashboards). Two read-only counts from the database for a period
// (Iraq days, both ends included; null = open) and a team (null = all). The manager, the admin and the planner read.

export type DashAttentionKind = "waiting_old" | "refused" | "not_comm" | "outdated" | "ticket" | "ticket_urgent" | "damaged";
export type DashAttention = { kind: DashAttentionKind; task_id: string | null; new_serial: string | null; team: string | null };

export type DashOverview = {
  from: string | null; to: string | null;
  cards: {
    installed: number; accepted: number; waiting: number; waiting_oldest: string | null; returned_now: number;
    sent_hexing: number; registered: number; refused: number; communicating: number; not_communicating: number;
    outdated: number; issues_open: number; tickets_open: number; tickets_urgent: number; previous: number | null;
    installed_all: number; customers: number; outdated_days: number;
  };
  daily: { day: string; installed: number; accepted: number }[];
  feeders: { feeder: string; installed: number; accepted: number; registered: number; communicating: number }[];
  attention: DashAttention[];
};

export type DashTeam = {
  team: string; installed: number; days: number; accepted: number; returned: number; waiting: number; techs: number;
  first_avg: number | null; last_avg: number | null; gap: number | null; target: number | null;
};
export type DashField = {
  from: string | null; to: string | null;
  all: Omit<DashTeam, "team"> & { teams: number };
  teams: DashTeam[];
  team_days: { team: string; day: string; n: number }[];
  reasons: { reason: string; n: number }[];
  techs: { technician: string; team: string; installed: number; returned: number }[];
};

const call = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export const dashOverview = (from: string | null, to: string | null, team: string | null) =>
  call<DashOverview>("dash_overview", { p_from: from, p_to: to, p_team: team });

export const dashField = (from: string | null, to: string | null, team: string | null) =>
  call<DashField>("dash_field", { p_from: from, p_to: to, p_team: team });

/** Active teams, for the team filter. */
export async function dashTeams(): Promise<string[]> {
  const { data, error } = await supabase.from("lookup_options").select("value").eq("kind", "team").eq("active", true).order("value");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.value as string);
}
