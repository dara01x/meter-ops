import { supabase, readAll } from "./supabase";
import { personNames } from "./lists";
import type { Cell } from "@/lib/xlsx";

// Phase 31: the encroachment customers' payments in the full app (the mini form's Payments screen).
// The database works out what is paid, left and late (view encroachment_accounts) and checks every action:
// only the payments officer and the admin read and record payments (migration 20261211130000 and later).

/** Where a payment was paid; null = not paid, or recorded before the choice existed (2026-12-26). */
export type PaidPlace = "home" | "company";
export type PayStatus = "paid" | "owe" | "late";
export type Account = {
  id: string; task_id: string; customer_name: string; customer_phone: string | null; new_serial: string; team: string; technician: string | null;
  payment_plan: 1 | 2 | 3; submitted_at: string; installed_on: string; paid: number; left_to_pay: number; next_due: string | null; next_n: number | null;
  days_overdue: number; pay_status: PayStatus;
};
export type Instalment = { id: string; n: number; of_n: number; amount: number; due_date: string; paid_on: string | null; receipt_no: string | null; note: string | null; paid_place: PaidPlace | null };
export type PayLog = { id: number; payment_id: string; action: "paid" | "cancelled"; amount: number; note: string | null; at: string; by: string | null; place: PaidPlace | null };

/** Every encroachment customer with what is paid and left, newest first. */
export async function listAccounts(): Promise<Account[]> {
  return readAll<Account>((a, b) => supabase.from("encroachment_accounts").select("*").order("submitted_at", { ascending: false }).order("id").range(a, b) as never);
}

/** One customer's instalments, the history of payments and cancellations, and the record's photo paths. */
export async function accountDetail(id: string): Promise<{ pays: Instalment[]; log: PayLog[]; photos: string[] }> {
  const [ps, inst] = await Promise.all([
    supabase.from("encroachment_payments").select("id, n, of_n, amount, due_date, paid_on, receipt_no, note, paid_place").eq("installation_id", id).order("n"),
    supabase.from("installations").select("photo_new, photo_final, photo_old, photo_seal_top, photo_seal_bottom, photo_coupon").eq("id", id).maybeSingle(),
  ]);
  if (ps.error) throw ps.error;
  const pays = (ps.data ?? []) as Instalment[];
  const lg = pays.length ? await supabase.from("encroachment_payment_log").select("id, payment_id, action, amount, note, at, by_user, paid_place").in("payment_id", pays.map((p) => p.id)).order("at", { ascending: false }) : { data: [] };
  const names = await personNames((lg.data ?? []).map((l) => (l.by_user as string | null) ?? ""));
  const log = (lg.data ?? []).map((l) => ({ id: l.id as number, payment_id: l.payment_id as string, action: l.action as PayLog["action"], amount: l.amount as number, note: l.note as string | null, at: l.at as string, place: (l.paid_place ?? null) as PaidPlace | null, by: l.by_user ? names[l.by_user as string] ?? null : null }));
  const photos = Object.values((inst.data ?? {}) as Record<string, string | null>).filter((x): x is string => !!x);
  return { pays, log, photos };
}

/** Record the next instalment as received (the amount is fixed by the plan). Only the first one has a place: the later ones are always paid at the company. */
export async function recordPayment(paymentId: string, paidOn: string, receipt: string | null, note: string | null, place: PaidPlace | null): Promise<boolean> {
  const { error } = await supabase.rpc("record_encroachment_payment", { p_payment: paymentId, p_paid_on: paidOn, p_receipt: receipt, p_note: note, ...(place ? { p_place: place } : {}) });
  return !error;
}
/** Cancel the last received instalment, with a reason (kept in the history). */
export async function cancelPayment(paymentId: string, reason: string): Promise<boolean> {
  const { error } = await supabase.rpc("cancel_encroachment_payment", { p_payment: paymentId, p_reason: reason });
  return !error;
}
/** A customer deleted from Payments (client edit 2026-12-26): the note, who and when. The meter itself is untouched. */
export type Removed = {
  id: string; task_id: string; customer_name: string; customer_phone: string | null; new_serial: string; team: string; payment_plan: 1 | 2 | 3;
  paid: number; reason: string; removed_by_name: string | null; removed_at: string;
};
/** The deleted customers, newest first. */
export async function listRemoved(): Promise<Removed[]> {
  return readAll<Removed>((a, b) => supabase.rpc("encroachment_removed").range(a, b) as never);
}
/** The note as it is saved: one line, or null when it is too short or too long to say why. */
export function cleanReason(v: string): string | null {
  const r = v.replace(/\s+/g, " ").trim();
  return r.length >= 3 && r.length <= 500 ? r : null;
}
/** Take a customer out of Payments and its totals, with a note. Nothing is erased. */
export async function removeAccount(id: string, reason: string): Promise<boolean> {
  const { error } = await supabase.rpc("remove_encroachment", { p_id: id, p_reason: reason });
  return !error;
}
/** Bring a deleted customer back to Payments. */
export async function restoreAccount(id: string): Promise<boolean> {
  const { error } = await supabase.rpc("restore_encroachment", { p_id: id });
  return !error;
}
/** Add, change or clear the customer's phone (the database cleans it to 07XXXXXXXXX). */
export async function setPhone(id: string, phone: string | null): Promise<boolean> {
  const { error } = await supabase.rpc("set_encroachment_phone", { p_id: id, p_phone: phone });
  return !error;
}

/** The plans' amount per instalment (admin changes them on the Lists page). */
export async function setPlanAmount(instalments: 1 | 2 | 3, amount: number): Promise<boolean> {
  const { error } = await supabase.from("encroachment_plans").update({ amount_each: amount, updated_at: new Date().toISOString() }).eq("instalments", instalments);
  return !error;
}

/** The customers on screen as an Excel sheet. */
export function accountsSheet(rows: Account[]): Cell[][] {
  return [["Installation No.", "Customer", "Phone", "Meter number", "Team", "Instalments", "Paid", "Left", "Next due", "Status"],
    ...rows.map((r) => [r.task_id, r.customer_name, r.customer_phone, r.new_serial, r.team, r.payment_plan, r.paid, r.left_to_pay, r.next_due, r.pay_status])];
}

/** Filters of the Payments page. status "owe" = everyone who still owes (late ones too). */
export type PayFilters = { status: "" | "owe" | "late" | "paid"; team: string; plan: string; q: string };
const ORDER: Record<PayStatus, number> = { late: 0, owe: 1, paid: 2 };
/** The customers matching team, plan and search (before the status filter): the counters count these. */
export function matchAccounts(rows: Account[], f: PayFilters): Account[] {
  const w = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => (!f.team || r.team === f.team) && (!f.plan || String(r.payment_plan) === f.plan)
    && w.every((x) => `${r.customer_name} ${r.customer_phone ?? ""} ${r.new_serial} ${r.task_id}`.toLowerCase().includes(x)));
}
/** The list shown: the status filter, late first, then the soonest due. */
export function shownAccounts(base: Account[], status: PayFilters["status"]): Account[] {
  return base.filter((r) => !status || (status === "owe" ? r.pay_status !== "paid" : r.pay_status === status))
    .sort((a, b) => ORDER[a.pay_status] - ORDER[b.pay_status] || (a.next_due ?? "9").localeCompare(b.next_due ?? "9"));
}
