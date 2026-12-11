import { supabase, readAll } from "./supabase";

// The control room's four statuses (phase 23). The database works out each meter's statuses
// (migration 20261212120000_control_room); the app lists them, marks communication, records and closes
// technical issues, and uploads HEXING's communication report.

export type HexingState = "not_sent" | "in_file" | "registered" | "refused";
export type IssueReason = "no_comm" | "wrong_reading" | "damaged" | "wiring" | "broken_seal" | "other";
export const ISSUE_REASONS: IssueReason[] = ["no_comm", "wrong_reading", "damaged", "wiring", "broken_seal", "other"];

export type ControlMeter = {
  id: string; task_id: string; customer_name: string | null; customer_account: string; new_serial: string; team: string;
  area: string | null; feeder: string | null; transformer: string | null; meter_type: string; is_encroachment: boolean;
  latitude: number | null; longitude: number | null; reviewed_at: string | null; reviewed_by: string | null;
  hexing: HexingState; hexing_file: string | null; hexing_at: string | null; hexing_msg: string | null;
  comm: boolean | null; comm_at: string | null; comm_seen_at: string | null; comm_hand: boolean;
  issue_id: number | null; issue_reason: IssueReason | null; issue_note: string | null; issue_at: string | null; issue_by: string | null;
};

export type HistoryItem = {
  kind: "review" | "file" | "result" | "comm" | "issue_open" | "issue_close";
  what: string; at: string; by: string | null; note: string | null; ref: string | null; undone: boolean;
};

export type CommReport = {
  id: string; file_name: string; made_by: string | null; made_at: string; row_count: number; communicating: number;
  not_communicating: number; ignored: number; undone_by: string | null; undone_at: string | null; undo_reason: string | null;
};
export type CommPreview = {
  rows: number; communicating: number; not_communicating: number; ignored: number; started: number; stopped: number; not_found: string[];
};

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export async function listMeters(): Promise<ControlMeter[]> {
  return readAll<ControlMeter>((a, b) => supabase.rpc("control_meters").range(a, b) as never);
}

export const meterHistory = (id: string) => call<HistoryItem[]>("control_meter_history", { p_id: id });

/** Communicating or not, by hand. The same client id twice is saved once. */
export const markComm = (id: string, comm: boolean, note: string, client: string) =>
  call<void>("mark_meter_comm", { p_id: id, p_comm: comm, p_note: note.trim(), p_client: client });

export const openIssue = (id: string, reason: IssueReason, note: string, client: string) =>
  call<number>("open_meter_issue", { p_id: id, p_reason: reason, p_note: note.trim(), p_client: client });

export const closeIssue = (issue: number, note: string) => call<void>("close_meter_issue", { p_issue: issue, p_note: note.trim() });

/** rows = [{m, ok, seen, raw}] read in the browser; nothing is saved. */
export const previewReport = (rows: unknown[]) => call<CommPreview>("preview_comm_report", { p_rows: rows });

export const saveReport = (fileName: string, client: string, columns: unknown, rows: unknown[]) =>
  call<CommReport>("save_comm_report", { p_file_name: fileName, p_client: client, p_columns: columns, p_rows: rows });

export const undoReport = (id: string, reason: string) => call<CommReport>("undo_comm_report", { p_id: id, p_reason: reason.trim() });

export async function listReports(): Promise<CommReport[]> {
  const { data, error } = await supabase.from("meter_comm_reports")
    .select("id, file_name, made_by, made_at, row_count, communicating, not_communicating, ignored, undone_by, undone_at, undo_reason")
    .order("made_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as CommReport[];
}

/** The column choice of the last report, offered again. */
export async function lastReportColumns(): Promise<unknown> {
  const { data } = await supabase.from("meter_comm_reports").select("columns").order("made_at", { ascending: false }).limit(1);
  return data?.[0]?.columns ?? null;
}
