import { supabase, readAll } from "./supabase";
import { PHOTOS, SendFailed, type InstallStatus, type MeterType, type PhotoKey } from "./install";
import { personNames } from "./lists";
import type { Cell } from "@/lib/xlsx";

// The office review (phases 18-20). The checks and the history are made by the database (migration
// 20261211200000_office_review); the screens only read them and call the review / resend functions.

export type FlagKind = "serial" | "account" | "far" | "gps" | "other" | "hour" | "late" | "work" | "area";
/** A warning found by the database. n = digits, m = metres, min = minutes late, code = the other meter's INS number. */
export type Flag = { k: FlagKind; n?: number; m?: number; min?: number; code?: string; at?: string };
export type Reason = "photo" | "serial" | "customer" | "reading" | "far" | "other";
export const REASONS: Reason[] = ["photo", "serial", "customer", "reading", "far", "other"];
export const PHOTO_KEYS: PhotoKey[] = ["old", "new", "final", "seal_bottom", "seal_top", "coupon"];
/** The column of each photo in the installations table. */
export const PHOTO_COL: Record<PhotoKey, keyof ReviewRow> = {
  old: "photo_old", new: "photo_new", final: "photo_final", seal_bottom: "photo_seal_bottom", seal_top: "photo_seal_top", coupon: "photo_coupon",
};

export type ReviewRow = {
  id: string; task_id: string; team: string; technician: string | null; customer_name: string | null; customer_account: string;
  customer_id: number | null; area: string; feeder: string; transformer: string; transformer_id: number | null; meter_type: MeterType;
  old_serial: string | null; old_reading: number | null; new_serial: string; new_reading: number | null;
  latitude: number; longitude: number; gps_accuracy_m: number | null;
  photo_old: string | null; photo_new: string; photo_final: string; photo_seal_top: string | null; photo_seal_bottom: string | null; photo_coupon: string | null;
  notes: string | null; status: InstallStatus; review_note: string | null; reviewed_by: string | null; reviewed_at: string | null;
  submitted_by: string; submitted_at: string; captured_at: string | null; source: "mini" | "app"; new_serial_scanned: boolean; is_encroachment: boolean;
  checks: Flag[]; return_reasons: Reason[] | null; retake_photos: PhotoKey[] | null; resent_at: string | null; work_task: string | null;
  // Phase 31: typed seal numbers (older ones read from the photos are marked), and the encroachment customer's phone.
  seal_top_no: string | null; seal_bottom_no: string | null; seal_from_photo: boolean; customer_phone: string | null;
};
const COLS = "id, task_id, team, technician, customer_name, customer_account, customer_id, area, feeder, transformer, transformer_id, meter_type, old_serial, old_reading, new_serial, new_reading, latitude, longitude, gps_accuracy_m, photo_old, photo_new, photo_final, photo_seal_top, photo_seal_bottom, photo_coupon, notes, status, review_note, reviewed_by, reviewed_at, submitted_by, submitted_at, captured_at, source, new_serial_scanned, is_encroachment, checks, return_reasons, retake_photos, resent_at, work_task, seal_top_no, seal_bottom_no, seal_from_photo, customer_phone";

/** Every record for the review, encroachment ones too (their payment parts are not read here), oldest first. */
export async function listReview(): Promise<ReviewRow[]> {
  return readAll<ReviewRow>((a, b) => supabase.from("installations").select(COLS).order("submitted_at").order("id").range(a, b) as never);
}

/** Accept (reasons empty) or return (reasons needed) one record. The database checks the role and the status. */
export async function reviewInstallation(id: string, accept: boolean, reasons: Reason[], note: string, photos: PhotoKey[]): Promise<void> {
  const { error } = await supabase.rpc("review_installation", { p_id: id, p_accept: accept, p_reasons: accept ? null : reasons, p_note: note.trim() || null, p_photos: accept || !photos.length ? null : photos });
  if (error) throw new Error(error.message);
}

export type HistoryAction = "sent" | "accepted" | "returned" | "sent_again" | "reopened" | "edited";
export type HistoryItem = { id: number; action: HistoryAction; by: string | null; at: string; note: string | null; reasons: Reason[] | null; photos: PhotoKey[] | null; changes: Record<string, [unknown, unknown]> | null };
export async function installationHistory(id: string): Promise<HistoryItem[]> {
  const { data, error } = await supabase.from("installation_events").select("id, action, by_user, at, note, reasons, photos, changes").eq("installation_id", id).order("at").order("id");
  if (error) throw error;
  const names = await personNames((data ?? []).map((e) => (e.by_user as string | null) ?? ""));
  return (data ?? []).map((e) => ({ id: e.id as number, action: e.action as HistoryAction, by: e.by_user ? names[e.by_user as string] ?? null : null, at: e.at as string, note: e.note as string | null, reasons: e.reasons as Reason[] | null, photos: e.photos as PhotoKey[] | null, changes: e.changes as HistoryItem["changes"] }));
}

const urlCache = new Map<string, { url: string; at: number }>();
/** Links to photos in the private bucket (valid for an hour; kept for 50 minutes). */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, need: string[] = [];
  for (const p of new Set(paths.filter(Boolean))) {
    const c = urlCache.get(p);
    if (c && Date.now() - c.at < 50 * 60_000) out[p] = c.url; else need.push(p);
  }
  if (need.length) {
    const { data } = await supabase.storage.from("installation-photos").createSignedUrls(need, 3600);
    for (const d of data ?? []) if (d.signedUrl && d.path) { out[d.path] = d.signedUrl; urlCache.set(d.path, { url: d.signedUrl, at: Date.now() }); }
  }
  return out;
}

export type Where = { customer: { lat: number; lng: number } | null; transformer: { lat: number; lng: number; code: string } | null };
/** The customer's and the transformer's positions from the network data (the office may read both). */
export async function recordPlace(r: Pick<ReviewRow, "customer_id" | "customer_account" | "transformer_id">): Promise<Where> {
  let customer: Where["customer"] = null, transformer: Where["transformer"] = null;
  const cq = r.customer_id != null ? supabase.from("customers").select("latitude, longitude").eq("id", r.customer_id)
    : r.customer_account.trim() ? supabase.from("customers").select("latitude, longitude").eq("account_no", r.customer_account.trim()) : null;
  const [c, t] = await Promise.all([
    cq ? cq.limit(1) : Promise.resolve({ data: [] }),
    r.transformer_id != null ? supabase.from("transformer_details").select("code, latitude, longitude").eq("transformer_id", r.transformer_id).limit(1) : Promise.resolve({ data: [] }),
  ]);
  const cu = (c.data as { latitude: number | null; longitude: number | null }[] | null)?.[0];
  if (cu?.latitude != null && cu.longitude != null) customer = { lat: cu.latitude, lng: cu.longitude };
  const tr = (t.data as { code: string; latitude: number | null; longitude: number | null }[] | null)?.[0];
  if (tr?.latitude != null && tr.longitude != null) transformer = { lat: tr.latitude, lng: tr.longitude, code: tr.code };
  return { customer, transformer };
}

/* ---------- the supervisor: returned to me, fixed and sent again ---------- */

/** The records sent back to this supervisor (mini form records too), oldest first. */
export async function listMyReturned(userId: string): Promise<ReviewRow[]> {
  const { data, error } = await supabase.from("installations").select(COLS).eq("submitted_by", userId).eq("status", "returned").order("reviewed_at");
  if (error) throw error;
  return data as unknown as ReviewRow[];
}

export type FixFields = Partial<{
  new_serial: string; new_reading: number | null; old_serial: string | null; old_reading: number | null; technician: string; meter_type: MeterType; notes: string | null;
  seal_top_no: string | null; seal_bottom_no: string | null;
}>;
export type FixInput = { installationId: string; clientId: string; userId: string; fields: FixFields; photos: Partial<Record<PhotoKey, Blob>> };

const isThere = (e: unknown) => /already exists|duplicate/i.test(String((e as Error)?.message ?? e)) || String((e as { statusCode?: string | number }).statusCode) === "409";

/** Uploads the new photos (new paths, nothing is replaced), then sends the fix. The same clientId sent again is kept once. */
export async function resendInstallation(i: FixInput): Promise<void> {
  const paths: Partial<Record<PhotoKey, string>> = {};
  try {
    await Promise.all(PHOTOS.map(async (p) => {
      const blob = i.photos[p.key]; if (!blob) return;
      const path = `${i.userId}/${i.clientId}/${p.key}.jpg`;
      const { error } = await supabase.storage.from("installation-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error && !isThere(error)) throw error;
      paths[p.key] = path;
    }));
  } catch (e) {
    const st = Number((e as { status?: number; statusCode?: string | number }).status ?? (e as { statusCode?: string | number }).statusCode);
    if (st >= 400 && st < 500 && st !== 408 && st !== 429) throw new SendFailed("refused", String((e as Error)?.message ?? e));
    throw new SendFailed("network", String((e as Error)?.message ?? e));
  }
  const { error } = await supabase.rpc("resend_installation", { p_id: i.installationId, p_client: i.clientId, p_fields: i.fields, p_photos: paths });
  if (error) {
    const m = String(error.message ?? "");
    if (/fetch|network|Failed to/i.test(m)) throw new SendFailed("network", m);
    if (/belongs to another meter/i.test(m)) throw new SendFailed("duplicate", m);
    throw new SendFailed("refused", m);
  }
}

// ---- Phase 31: Omed's tools from the mini form (edit, turn into encroachment, delete forever, Excel, seals sheet) ----

/** What the office may correct. Team, area, feeder and transformer only on mini-form records (an app record takes them from its task). */
export type EditFields = Partial<{
  team: string; area: string; feeder: string; transformer: string; technician: string | null; customer_account: string; customer_name: string | null;
  meter_type: MeterType; old_serial: string | null; old_reading: number | null; new_serial: string; seal_top_no: string | null; seal_bottom_no: string | null; notes: string | null;
}>;
export type EditError = "dupSerial" | "failed";
/** Save the office's corrections (only the changed fields), and the encroachment phone if it changed. Typing a seal number clears "read from the photo". */
export async function editInstallation(id: string, fields: EditFields, phone?: { value: string | null }): Promise<EditError | null> {
  if (phone) { const { error } = await supabase.rpc("set_encroachment_phone", { p_id: id, p_phone: phone.value }); if (error) return "failed"; }
  if (!Object.keys(fields).length) return null;
  const row = { ...fields, ...("seal_top_no" in fields || "seal_bottom_no" in fields ? { seal_from_photo: false } : {}) };
  const { error } = await supabase.from("installations").update(row).eq("id", id);
  if (error) return error.code === "23505" ? "dupSerial" : "failed";
  return null;
}

export type MarkInput = { name: string; phone: string | null; plan: 1 | 2 | 3; start: string; paid: { on: string; receipt: string | null } | null };
/** An older record becomes an encroachment record: the database makes its payment schedule (the first one paid if said so). */
export async function markEncroachment(id: string, m: MarkInput): Promise<boolean> {
  const { error } = await supabase.rpc("mark_encroachment", { p_id: id, p_name: m.name, p_phone: m.phone, p_plan: m.plan, p_start: m.start, p_first_paid: !!m.paid, p_paid_on: m.paid?.on ?? null, p_receipt: m.paid?.receipt ?? null });
  return !error;
}

export type DeleteError = "hexing" | "ticket" | "stock" | "reason" | "failed";
/** What erasing would also take with it, and what the user should know first (migration 20261220120000). */
export type DeleteWarning = "hexing_live" | "hexing_result" | "open_repair" | "stock";
export type DeletePreview = { id: string; task_id: string; payments: number; tickets: number; issues: number; checks: number; warnings: DeleteWarning[] };
export async function deletePreview(ids: string[]): Promise<DeletePreview[]> {
  const { data, error } = await supabase.rpc("delete_preview", { p_ids: ids });
  if (error) throw new Error(error.message);
  return (data ?? []) as DeletePreview[];
}
/** Every record has these two photos: they can be replaced, not deleted. */
export const MUST_HAVE: PhotoKey[] = ["new", "final"];
/** Replace, add (from = null) or delete (blob = null) one photo. "stale" = someone changed it meanwhile. The old file stays for the history. */
export async function changePhoto(id: string, photo: PhotoKey, from: string | null, blob: Blob | null, userId: string): Promise<"ok" | "stale" | "failed"> {
  const files = supabase.storage.from("installation-photos");
  const path = blob ? `${userId}/${crypto.randomUUID()}/${photo}.jpg` : null;
  try {
    if (blob && path) { const { error } = await files.upload(path, blob, { contentType: "image/jpeg", upsert: false }); if (error) return "failed"; }
    const { error } = await supabase.rpc("change_installation_photo", { p_id: id, p_photo: photo, p_from: from, p_path: path });
    if (!error) return "ok";
    // Refused: take the uploaded file back (the storage rule removes only photos no record uses).
    if (path) await files.remove([path]).catch(() => {});
    return /changed meanwhile/.test(error.message ?? "") ? "stale" : "failed";
  } catch { return "failed"; }
}

/** Erase a record forever (the database keeps one log line), then its photo files. */
export async function deleteInstallation(id: string, reason: string): Promise<DeleteError | null> {
  const { data, error } = await supabase.rpc("delete_installation", { p_id: id, p_reason: reason });
  if (error) { const m = error.message ?? ""; return /HEXING/.test(m) ? "hexing" : /ticket/.test(m) ? "ticket" : /stock/.test(m) ? "stock" : /why|reason/i.test(m) ? "reason" : "failed"; }
  const paths = (data as string[] | null) ?? [];
  // Files left behind are harmless; the storage rule lets the office remove only photos no record uses.
  if (paths.length) { try { await supabase.storage.from("installation-photos").remove(paths); } catch { /* fine */ } }
  return null;
}

const TYPE_EN: Record<MeterType, string> = { single_phase: "Single phase", three_phase: "Three phase", ct: "CT" };
/** The records on screen as an Excel sheet (the mini form's columns; no payment plan: the office does not see it). */
export async function recordsSheet(rows: ReviewRow[]): Promise<Cell[][]> {
  const names = await personNames(rows.map((r) => r.submitted_by));
  const head = ["Date", "Team", "Technician", "Installation No.", "Account", "Customer", "Encroachment", "Customer phone", "Area", "Feeder", "Transformer", "Meter type", "Old serial", "Old reading", "New serial", "New reading", "Top seal", "Bottom seal", "Latitude", "Longitude", "GPS accuracy m", "Submitted by", "Status", "Review note", "Notes"];
  return [head, ...rows.map((r) => [
    new Date(r.submitted_at).toLocaleString("en-GB", { timeZone: "Asia/Baghdad", hour12: false }), r.team, r.technician, r.task_id, r.customer_account, r.customer_name, r.is_encroachment ? "Yes" : "",
    r.customer_phone, r.area, r.feeder, r.transformer, TYPE_EN[r.meter_type], r.old_serial, r.old_reading, r.new_serial, r.new_reading, r.seal_top_no, r.seal_bottom_no,
    r.latitude, r.longitude, r.gps_accuracy_m, names[r.submitted_by] ?? "", r.status, r.review_note, r.notes,
  ])];
}
/** The seals sheet, like the company's paper list: one row per record on screen, oldest first, right to left. */
export function sealsSheet(rows: ReviewRow[]): Cell[][] {
  const head = ["ت", "الاسم", "رقم الحساب", "رقم المقياس", "رقم المقياس الجديد", "رقم الختم العلوي", "رقم الختم السفلي"];
  return [head, ...[...rows].sort((a, b) => a.submitted_at.localeCompare(b.submitted_at)).map((r, i) => [i + 1, r.customer_name, r.customer_account, r.old_serial, r.new_serial, r.seal_top_no, r.seal_bottom_no])];
}
