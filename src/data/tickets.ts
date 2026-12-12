import { supabase, readAll } from "./supabase";
import type { IssueReason } from "./control";

// Technical tickets (phase 25, migration 20261212180000_tickets). A ticket comes from a meter's technical issue and
// is assigned to a technical engineer. The control room and the admin open and assign; engineers, office and managers
// read. The work steps after "assigned" (start, repair completed, check, close) come in phase 26.

export type TicketStatus = "open" | "assigned" | "in_progress" | "repaired" | "waiting_check" | "closed";
export const TICKET_STATUSES: TicketStatus[] = ["open", "assigned", "in_progress", "repaired", "waiting_check", "closed"];
export type Priority = "normal" | "urgent";

export type Ticket = {
  id: string; code: string; installation_id: string; task_id: string; customer_name: string | null; customer_account: string;
  new_serial: string; team: string; feeder: string | null; area: string | null; latitude: number | null; longitude: number | null;
  issue_id: number; issue_reason: IssueReason; issue_note: string | null; priority: Priority; need: string | null; status: TicketStatus;
  engineer_id: string | null; engineer_name: string | null; assigned_at: string | null; opened_by: string | null; opened_at: string;
  closed_at: string | null; updated_at: string | null;
};

export type TicketEngineer = { id: string; full_name: string; open_count: number };

export type TicketEventKind = "opened" | "assigned" | "reassigned" | "started" | "repaired" | "sent_check" | "checked_ok" | "checked_bad" | "closed" | "reopened";
export type TicketEvent = { kind: TicketEventKind; engineer: string | null; note: string | null; by: string | null; at: string };

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

/** Every ticket: not closed first, urgent first, then the oldest. */
export async function listTickets(): Promise<Ticket[]> {
  return readAll<Ticket>((a, b) => supabase.rpc("tickets_list").range(a, b) as never);
}

/** Active technical engineers and how many tickets each has that are not closed. */
export const ticketEngineers = () => call<TicketEngineer[]>("ticket_engineers");

export const ticketHistory = (id: string) => call<TicketEvent[]>("ticket_history", { p_id: id });

/** Open a ticket from a meter. reason is used only when the meter has no open issue. The same client id twice = one ticket. */
export const openTicket = (installation: string, reason: IssueReason | null, priority: Priority, need: string, engineer: string | null, client: string) =>
  call<Ticket>("open_ticket", { p_installation: installation, p_reason: reason, p_priority: priority, p_need: need.trim() || null, p_engineer: engineer, p_client: client });

/** Assign, or move to another engineer (a reason is needed then). */
export const assignTicket = (ticket: string, engineer: string, reason: string) =>
  call<Ticket>("assign_ticket", { p_ticket: ticket, p_engineer: engineer, p_reason: reason.trim() || null });
