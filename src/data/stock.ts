import { supabase, readAll } from "./supabase";
import { personNames } from "./lists";

// Meter stock (phase 27, migration 20261212240000_meter_stock). Each smart meter is followed by its number:
// received into the warehouse, issued to a team, returned or recorded as damaged. "Installed" is read from the
// installation records (nothing changes there). The admin and the planner record movements (batches SM-0001…);
// manager, office and control room read.

export type StockKind = "receive" | "issue" | "return" | "damage";
export const STOCK_KINDS: StockKind[] = ["receive", "issue", "return", "damage"];
export type StockStatus = "warehouse" | "team" | "installed" | "damaged";
export const STOCK_STATUSES: StockStatus[] = ["warehouse", "team", "installed", "damaged"];
export type StockWhy = "bad_number" | "exists" | "not_found" | "installed" | "not_in_warehouse" | "not_with_team" | "damaged";

/** One meter: in the stock records (in_stock), or installed with no record (in_stock false). */
export type StockMeter = {
  serial: string; status: StockStatus; in_stock: boolean; team: string | null;
  installation_id: string | null; task_id: string | null; inst_team: string | null; customer_name: string | null; installed_at: string | null;
  issued_team: string | null; issued_at: string | null;
  last_code: string | null; last_kind: StockKind | null; last_at: string | null; last_note: string | null;
};

export type StockCheckRow = {
  serial: string; ok: boolean; why: StockWhy | null; cur_status: StockStatus | "void" | null; cur_team: string | null;
  installation_id: string | null; task_id: string | null;
};

export type StockBatch = {
  id: number; code: string; kind: StockKind; team: string | null; note: string | null; meter_count: number;
  by_user: string | null; at: string; undone_by: string | null; undone_at: string | null; undo_reason: string | null;
};

export type StockEvent = {
  at: string; code: string; kind: StockKind | "installed"; undo: boolean;
  from_status: string | null; from_team: string | null; to_status: string; to_team: string | null;
  installation_id: string | null; note: string | null; by_user: string | null;
};

export type StockTeam = { team: string; issued: number; installed: number; with_now: number; returned: number; damaged: number };

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

/** Every meter in the stock records (not voided) and every installed meter with no record. */
export const listStock = () => readAll<StockMeter>((a, b) => supabase.rpc("stock_list").range(a, b) as never);

/** Each team: issued, installed, with them now, returned, damaged. */
export const stockTeams = () => call<StockTeam[]>("stock_teams");

/** The check shown before saving: one row per distinct number. */
export const stockCheck = (kind: StockKind, team: string | null, serials: string[]) =>
  call<StockCheckRow[]>("stock_check", { p_kind: kind, p_team: team, p_serials: serials });

/** Save a movement: only the numbers that pass the check. The same client id twice = one movement. */
export const stockMove = (kind: StockKind, team: string | null, serials: string[], note: string, client: string) =>
  call<StockBatch>("stock_move", { p_kind: kind, p_team: team, p_serials: serials, p_note: note.trim() || null, p_client: client });

/** Undo a movement with a reason (refused if one of its meters moved since). */
export const undoStockBatch = (batch: number, reason: string) => call<StockBatch>("undo_stock_batch", { p_batch: batch, p_reason: reason.trim() });

/** A meter's history, newest first (movements and the installation). */
export const stockHistory = async (serial: string) => (await call<StockEvent[] | null>("stock_history", { p_serial: serial })) ?? [];

/** Every movement, newest first. */
export const listBatches = () => readAll<StockBatch>((a, b) =>
  supabase.from("stock_batches").select("id, code, kind, team, note, meter_count, by_user, at, undone_by, undone_at, undo_reason")
    .order("id", { ascending: false }).range(a, b));

/** The meters of one movement (for its detail and the Excel export). */
export async function batchSerials(batch: number): Promise<string[]> {
  const rows = await readAll<{ serial: string }>((a, b) => supabase.from("stock_moves").select("serial").eq("batch_id", batch).eq("undo", false).order("id").range(a, b));
  return rows.map((r) => r.serial);
}

/** Active teams, for "issue to a team". */
export async function activeTeams(): Promise<string[]> {
  const { data, error } = await supabase.from("lookup_options").select("value").eq("kind", "team").eq("active", true).order("value");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.value as string);
}

export { personNames };
