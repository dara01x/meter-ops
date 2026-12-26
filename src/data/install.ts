import type { PaidPlace } from "./payments";
import { supabase } from "./supabase";
import type { Fix } from "./work";

// The installation form (phase 14). A record goes into the same table the mini form uses (public.installations);
// the database checks it again on arrival (trigger private.installation_check).

export type MeterType = "single_phase" | "three_phase" | "ct";
export type InstallStatus = "pending" | "approved" | "returned";
export type NearCustomer = {
  id: number; name: string | null; account_no: string | null; meter_no: string | null; kind: "regular" | "encroachment";
  category: string | null; lat: number; lng: number; distance_m: number | null; installed: string | null;
};
export type TaskTransformer = { id: number; code: string; lat: number | null; lng: number | null };
export type Precheck = {
  serial: { code: string; team: string | null; at: string } | null;
  account: { code: string; at: string } | null;
  account_known: boolean;
};
export type PhotoKey = "old" | "new" | "final" | "seal_top" | "seal_bottom" | "coupon";
export const PHOTOS: { key: PhotoKey; required: boolean }[] = [
  { key: "old", required: false }, { key: "new", required: true }, { key: "final", required: true },
  { key: "seal_top", required: true }, { key: "seal_bottom", required: true }, { key: "coupon", required: true },
];
export type TaskInstallation = { id: string; task_id: string; customer_name: string | null; customer_account: string; new_serial: string; status: InstallStatus; review_note: string | null; submitted_at: string };

/** Digits only (Arabic and Persian digits are turned into 0-9), as the mini form does. */
export function digits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, "");
}
/** A seal number as the database accepts it: 3 to 15 digits. */
export const sealOk = (s: string) => /^\d{3,15}$/.test(digits(s));
/** A phone as the database keeps it (07XXXXXXXXX): +964 / 00964 / 964 become 0; "" if nothing typed. */
export function cleanPhone(s: string): string {
  return digits(s.replace(/^\s*(\+|00)?\s*964/, "0"));
}
export const phoneOk = (s: string) => /^07\d{9}$/.test(s);
/** Encroachment payment plans: number of instalments → amount of each (set by the administrator). */
export async function listPlans(): Promise<Record<number, number>> {
  const { data, error } = await supabase.from("encroachment_plans").select("instalments, amount_each");
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((p) => [p.instalments as number, Number(p.amount_each)]));
}
/** An encroachment customer (no account; pays for the meter): phone may be empty, plan 1-3, the first payment made now, at home or at the company. */
export type EncInput = { phone: string; plan: 1 | 2 | 3; receipt: string; place?: PaidPlace }; // no place: kept on the phone before the choice existed

/** A reading like "34897" or "123.5" (Arabic digits and a comma allowed); null if empty, NaN if not a number. */
export function readingOf(s: string): number | null {
  const x = s.trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/،/g, ".").replace(/,/g, ".");
  if (!x) return null;
  return /^\d+(\.\d+)?$/.test(x) ? Number(x) : NaN;
}
/** Metres between two points (small distances). */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dy = (a.lat - b.lat) * 111320, dx = (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.round(Math.hypot(dx, dy));
}

export async function taskTransformers(taskId: string): Promise<TaskTransformer[]> {
  const { data, error } = await supabase.rpc("form_task_transformers", { p_task: taskId });
  if (error) throw error;
  return data as TaskTransformer[];
}
export async function customersNear(lat: number, lng: number, limit = 8): Promise<NearCustomer[]> {
  const { data, error } = await supabase.rpc("form_customers_near", { p_lat: lat, p_lng: lng, p_limit: limit });
  if (error) throw error;
  return data as NearCustomer[];
}
export async function customersFind(q: string, at: Fix | null): Promise<NearCustomer[]> {
  const { data, error } = await supabase.rpc("form_customers_find", { p_q: q, p_lat: at?.lat ?? null, p_lng: at?.lng ?? null });
  if (error) throw error;
  return data as NearCustomer[];
}
export async function precheck(serial: string, account: string, customerId: number | null): Promise<Precheck> {
  const { data, error } = await supabase.rpc("form_precheck", { p_serial: serial, p_account: account, p_customer: customerId });
  if (error) throw error;
  return data as Precheck;
}

/** The records sent from this task (this supervisor's own), newest first. */
export async function listTaskInstallations(taskId: string): Promise<TaskInstallation[]> {
  const { data, error } = await supabase.from("installations")
    .select("id, task_id, customer_name, customer_account, new_serial, status, review_note, submitted_at")
    .eq("work_task", taskId).order("submitted_at", { ascending: false });
  if (error) throw error;
  return data as TaskInstallation[];
}

export type SendInput = {
  clientId: string; userId: string; taskId: string; transformerId: number; technician: string; customerId: number | null;
  account: string; customerName: string; meterType: MeterType; oldSerial: string; oldReading: number | null;
  newSerial: string; scanned: boolean; notes: string; fix: Fix; photos: Partial<Record<PhotoKey, Blob>>;
  /** Typed seal numbers (phase 31). Older records waiting in the outbox may not have them. */
  sealTop?: string; sealBottom?: string;
  /** Set when the customer is an encroachment customer (phase 31). */
  enc?: EncInput | null;
  /** From the outbox: when the meter was saved on the phone (the database works out how late it is from the phone's clock at sending). */
  capturedAt?: string;
};
export class SendFailed extends Error { constructor(public kind: "network" | "duplicate" | "refused", public detail: string) { super(detail); } }

const isThere = (e: unknown) => /already exists|duplicate/i.test(String((e as Error)?.message ?? e)) || String((e as { statusCode?: string | number }).statusCode) === "409";

/** Uploads the photos, then the record. The same clientId sent again never makes a second record. */
export async function sendInstallation(i: SendInput): Promise<string> {
  const paths: Partial<Record<PhotoKey, string>> = {};
  try {
    // The photos go up together, so a send takes as long as the slowest one.
    await Promise.all(PHOTOS.map(async (p) => {
      const blob = i.photos[p.key]; if (!blob) return;
      const path = `${i.userId}/${i.clientId}/${p.key}.jpg`;
      // No overwrite: a supervisor may add photos but not replace them. A photo that is already there came from an
      // earlier try of this same record (same id, same picture), so it is as good as uploaded.
      const { error } = await supabase.storage.from("installation-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error && !isThere(error)) throw error;
      paths[p.key] = path;
    }));
  } catch (e) {
    const st = Number((e as { status?: number; statusCode?: string | number }).status ?? (e as { statusCode?: string | number }).statusCode);
    // The storage service refused it (not a lost connection): do not wait for the internet, show the reason.
    if (st >= 400 && st < 500 && st !== 408 && st !== 429) throw new SendFailed("refused", String((e as Error)?.message ?? e));
    throw new SendFailed("network", String((e as Error)?.message ?? e));
  }
  const row = {
    client_id: i.clientId, task_id: "", team: "", technician: i.technician.trim(), customer_account: i.account, customer_name: i.customerName.trim() || null,
    area: "", feeder: "", transformer: "", meter_type: i.meterType, old_serial: i.oldSerial || null, old_reading: i.oldReading,
    new_serial: i.newSerial, latitude: i.fix.lat, longitude: i.fix.lng, gps_accuracy_m: Math.round(i.fix.acc),
    photo_old: paths.old ?? null, photo_new: paths.new, photo_final: paths.final, photo_seal_top: paths.seal_top, photo_seal_bottom: paths.seal_bottom,
    photo_coupon: paths.coupon, notes: i.notes.trim() || null, submitted_by: i.userId,
    work_task: i.taskId, customer_id: i.customerId, transformer_id: i.transformerId, new_serial_scanned: i.scanned,
    captured_at: i.capturedAt ?? null, phone_sent_at: i.capturedAt ? new Date().toISOString() : null,
    seal_top_no: digits(i.sealTop ?? "") || null, seal_bottom_no: digits(i.sealBottom ?? "") || null,
    // The database makes the payment schedule from these and records instalment 1 as received (same as the mini form).
    ...(i.enc ? { is_encroachment: true, customer_phone: cleanPhone(i.enc.phone) || null, payment_plan: i.enc.plan, first_receipt_no: digits(i.enc.receipt) || null, first_paid_place: i.enc.place ?? null } : {}),
  };
  const { error } = await supabase.from("installations").insert(row);
  if (error) {
    const m = String(error.message ?? "");
    if (error.code === "23505" && m.includes("new_serial")) throw new SendFailed("duplicate", m);
    if (/fetch|network|Failed/i.test(m)) throw new SendFailed("network", m);
    throw new SendFailed("refused", m);
  }
  const { data } = await supabase.from("installations").select("task_id").eq("client_id", i.clientId).maybeSingle();
  return (data as { task_id: string } | null)?.task_id ?? "";
}
