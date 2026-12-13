import { supabase } from "./supabase";

// Dashboards (phase 28, migration 20261213000000_dashboards). Read-only counts from the database for a period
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
  /** Meters installed on the tasks that make up the target (not every meter: most have no task). */
  done: number | null;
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

// Phase 29 (migration 20261213020000_dashboards_2): the map (admin, manager, planner), meter monitoring and technical
// work (those three and the control room).

/** [id, INS, meter number, team, lat, lon, GPS accuracy m, review status, HEXING, communicating, open issue,
 *   nearest transformer id, its distance m] */
export type DashPoint = [string, string | null, string | null, string | null, number | null, number | null, number | null,
  string, string | null, boolean | null, boolean, number | null, number | null];
/** [id, name, feeder, lat, lon, customers nearest to it (only where it has meters), meters] */
export type DashTransformer = [number, string, string | null, number, number, number | null, number];
export type DashMap = {
  cell: { lat: number; lon: number };
  cards: { meters: number; no_gps: number; transformers_used: number; transformers: number; customers: number;
    started_customers: number; started_meters: number; weak_gps: number; outside: number };
  points: DashPoint[];
  /** [row, column, customers, meters] */
  cells: [number, number, number, number][];
  transformers: DashTransformer[];
};

export type DashStep = { n: number; avg_h: number | null; p90_h: number | null };
export type DashMonitor = {
  from: string | null; to: string | null;
  cards: { accepted: number; registered: number; communicating: number; not_communicating: number; outdated: number;
    outdated_days: number; acc_to_reg_h: number | null };
  steps: (DashStep & { step: "review" | "to_file" | "to_reg" | "to_comm" })[];
  waiting: { step: DashWaitStep; b0: number; b1: number; b2: number; b3: number; n: number }[];
  waiting_list: { step: DashWaitStep; task_id: string | null; new_serial: string | null; team: string | null; since: string | null }[];
  comm_daily: { day: string; comm: number; not_comm: number }[];
  feeders: { feeder: string; registered: number; not_comm: number; outdated: number }[];
  refusals: { reason: string; n: number }[];
};
export type DashWaitStep = "review" | "to_send" | "to_reg" | "to_comm";

export type DashTicketRow = { code: string; task_id: string | null; new_serial: string | null; team: string | null; engineer: string | null;
  status: string; priority: string; opened_at: string; started_at?: string | null; sent_at?: string | null; closed_at?: string | null };
export type DashTech = {
  from: string | null; to: string | null;
  cards: { opened: number; closed: number; open_now: number; urgent_now: number; fix_avg_h: number | null; sent_back: number; reopened: number };
  daily: { day: string; opened: number; closed: number }[];
  stages: (DashStep & { stage: "start" | "work" | "check" })[];
  engineers: { engineer_id: string; engineer: string | null; assigned: number; closed: number; open: number; fix_avg_h: number | null; sent_back: number }[];
  reasons: { reason: string; n: number }[];
  open: DashTicketRow[];
  tickets: DashTicketRow[];
};

export const dashMap = (from: string | null, to: string | null, team: string | null) =>
  call<DashMap>("dash_map", { p_from: from, p_to: to, p_team: team });
export const dashMonitor = (from: string | null, to: string | null, team: string | null) =>
  call<DashMonitor>("dash_monitor", { p_from: from, p_to: to, p_team: team });
export const dashTech = (from: string | null, to: string | null, team: string | null) =>
  call<DashTech>("dash_tech", { p_from: from, p_to: to, p_team: team });

/** Active teams, for the team filter. */
export async function dashTeams(): Promise<string[]> {
  const { data, error } = await supabase.from("lookup_options").select("value").eq("kind", "team").eq("active", true).order("value");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.value as string);
}
