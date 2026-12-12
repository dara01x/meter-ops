import { supabase, readAll } from "./supabase";
import type { IssueReason } from "./control";

// Technical tickets (phase 25, migration 20261212180000_tickets). A ticket comes from a meter's technical issue and
// is assigned to a technical engineer. The control room and the admin open and assign; engineers, office and managers
// read. Phase 26 (migration 20261212220000_ticket_work): the engineer starts, records the repair with 1-3 photos and
// sends it for the check; the control room closes it (fixed) or sends it back (not fixed), and can reopen a closed one.

export type TicketStatus = "open" | "assigned" | "in_progress" | "repaired" | "waiting_check" | "closed";
export const TICKET_STATUSES: TicketStatus[] = ["open", "assigned", "in_progress", "repaired", "waiting_check", "closed"];
export type Priority = "normal" | "urgent";

export type Ticket = {
  id: string; code: string; installation_id: string; task_id: string; customer_name: string | null; customer_account: string;
  new_serial: string; team: string; feeder: string | null; area: string | null; latitude: number | null; longitude: number | null;
  issue_id: number; issue_reason: IssueReason; issue_note: string | null; priority: Priority; need: string | null; status: TicketStatus;
  engineer_id: string | null; engineer_name: string | null; assigned_at: string | null; opened_by: string | null; opened_at: string;
  closed_at: string | null; updated_at: string | null;
  started_at: string | null; repaired_at: string | null; repair_note: string | null; repair_photos: string[] | null;
  sent_check_at: string | null; closed_by: string | null; comm: boolean | null; comm_at: string | null;
};

export type TicketEngineer = { id: string; full_name: string; open_count: number };

export type TicketEventKind = "opened" | "assigned" | "reassigned" | "started" | "repaired" | "sent_check" | "checked_ok" | "checked_bad" | "closed" | "reopened";
export type TicketEvent = { kind: TicketEventKind; engineer: string | null; note: string | null; photos: string[] | null; by: string | null; at: string };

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

// ── Phase 26: the work steps ─────────────────────────────────────────────────────────────────────

/** Engineer: assigned → in progress (again: nothing changes). */
export const startTicket = (ticket: string) => call<Ticket>("start_ticket", { p_ticket: ticket });

/** Engineer: what was fixed and 1-3 photos already uploaded to the ticket's folder → repair completed. */
export const repairTicket = (ticket: string, note: string, photos: string[]) =>
  call<Ticket>("repair_ticket", { p_ticket: ticket, p_note: note.trim(), p_photos: photos });

/** Engineer: repair completed → back to in progress (before sending). */
export const unrepairTicket = (ticket: string) => call<Ticket>("unrepair_ticket", { p_ticket: ticket });

/** Engineer: repair completed → waiting for the control room check. */
export const sendTicketCheck = (ticket: string) => call<Ticket>("send_ticket_check", { p_ticket: ticket });

/** Control room: fixed (closes the ticket and the meter's technical issue) or not fixed (back to the engineer). A note is required. */
export const checkTicket = (ticket: string, ok: boolean, note: string) =>
  call<Ticket>("check_ticket", { p_ticket: ticket, p_ok: ok, p_note: note.trim() });

/** Control room: a closed ticket back to "assigned", with a reason and an engineer. */
export const reopenTicket = (ticket: string, reason: string, engineer: string) =>
  call<Ticket>("reopen_ticket", { p_ticket: ticket, p_reason: reason.trim(), p_engineer: engineer });

const BUCKET = "ticket-photos";

/** Upload one repair photo (already made smaller) into the ticket's folder; returns its path. Never overwrites. */
export async function uploadTicketPhoto(ticket: string, blob: Blob): Promise<string> {
  const path = `${ticket}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

const urlCache = new Map<string, { url: string; at: number }>();
/** Links to repair photos (valid for an hour; kept for 50 minutes). */
export async function ticketPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, need: string[] = [];
  for (const p of new Set(paths.filter(Boolean))) {
    const c = urlCache.get(p);
    if (c && Date.now() - c.at < 50 * 60_000) out[p] = c.url; else need.push(p);
  }
  if (need.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600);
    for (const d of data ?? []) if (d.signedUrl && d.path) { out[d.path] = d.signedUrl; urlCache.set(d.path, { url: d.signedUrl, at: Date.now() }); }
  }
  return out;
}
