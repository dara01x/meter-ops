import { supabase } from "./supabase";
import { SendFailed, customersNear as serverNear, customersFind as serverFind, PHOTOS, sendInstallation, taskTransformers as serverTransformers, type NearCustomer, type PhotoKey, type SendInput, type TaskTransformer } from "./install";
import { startWork, stopWork, WorkFailed, type Fix } from "./work";
import { resendInstallation, type FixFields } from "./review";
import { findCustomers, nearestCustomers, type AreaCustomer, type OutKind, type OutLite, type OutState } from "@/lib/outboxView";

// The outbox (phase 16): what the supervisor does without internet is kept on the phone (IndexedDB) and sent by
// itself, in order, when the internet returns. Every item carries an id made on the phone, so sending it twice
// never makes two records. A record the database refuses stays here as "needs a fix" with the reason.

export type OutItem = OutLite & {
  seq: number; userId: string; taskCode: string; taskArea: string; tries: number; reason?: string; reasonKind?: "duplicate" | "refused" | "gone" | "work";
  meter?: Omit<SendInput, "photos" | "userId" | "taskId" | "capturedAt"> & { photos: Partial<Record<PhotoKey, Blob>>; bytes: number; customerLabel: string };
  /** A returned record fixed on the phone (phase 20): the changed fields and the new photos, sent to resend_installation. */
  fixed?: { installationId: string; clientId: string; fields: FixFields; photos: Partial<Record<PhotoKey, Blob>>; bytes: number; code: string; label: string };
};

/* ---------- IndexedDB ---------- */
const DB = "mo-field";
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("outbox", { keyPath: "id" }); r.result.createObjectStore("area", { keyPath: "id" }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { dbp = null; reject(r.error); };
  });
  return dbp;
}
async function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => { const r = run(d.transaction(store, mode).objectStore(store)); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}
/** Ask the browser not to clear what is kept on the phone. */
export function keepStorage() { try { void navigator.storage?.persist?.(); } catch { /* not available */ } }

/* ---------- listening ---------- */
type Listener = () => void;
const listeners = new Set<Listener>();
let busy = false, sentTick = 0, lastSent: { n: number; at: number } | null = null;
const emit = () => listeners.forEach((f) => f());
export const onOutboxChange = (f: Listener) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const outboxStatus = () => ({ sending: busy, sentTick, lastSent });
let channel: BroadcastChannel | null = null;
try { channel = new BroadcastChannel("mo-outbox"); channel.onmessage = () => emit(); } catch { /* old browser */ }
const changed = () => { emit(); try { channel?.postMessage(1); } catch { /* ignore */ } };

/* ---------- the items ---------- */
export async function listOutbox(userId: string): Promise<OutItem[]> {
  try {
    const all = await tx<OutItem[]>("outbox", "readonly", (s) => s.getAll());
    return all.filter((i) => i.userId === userId).sort((a, b) => a.seq - b.seq);
  } catch { return []; }
}
let counter = 0;
const nextSeq = () => Date.now() * 1000 + (counter++ % 1000);
async function put(item: OutItem) { await tx("outbox", "readwrite", (s) => s.put(item)); }
export async function removeItem(id: string) { await tx("outbox", "readwrite", (s) => s.delete(id)); changed(); }

type Base = { userId: string; taskId: string; taskCode: string; taskArea: string };
export async function queueStart(b: Base, sessionId: string, fix: Fix | null) {
  await put({ ...b, id: crypto.randomUUID(), seq: nextSeq(), kind: "start", state: "wait", at: new Date().toISOString(), tries: 0, start: { sessionId, fix } });
  changed();
}
export async function queueStop(b: Base, sessionId: string, stopKind: "break" | "finish", fix: Fix | null) {
  await put({ ...b, id: crypto.randomUUID(), seq: nextSeq(), kind: "stop", state: "wait", at: new Date().toISOString(), tries: 0, stop: { sessionId, stopKind, fix } });
  changed();
}
/** A meter saved on the phone. `replaces` is the id of a "needs a fix" item this one takes the place of. */
export async function queueMeter(b: Base, input: SendInput, customerLabel: string, replaces?: string) {
  const { photos, userId: _u, taskId: _t, capturedAt: _c, ...rest } = input;
  const bytes = Object.values(photos).reduce((a, p) => a + (p?.size ?? 0), 0);
  if (replaces) await tx("outbox", "readwrite", (s) => s.delete(replaces));
  await put({ ...b, id: crypto.randomUUID(), seq: nextSeq(), kind: "meter", state: "wait", at: new Date().toISOString(), tries: 0, meter: { ...rest, photos, bytes, customerLabel } });
  changed();
}
/** A fix of a returned record, saved on the phone. */
export async function queueFix(userId: string, fixed: NonNullable<OutItem["fixed"]>) {
  await put({ userId, taskId: "", taskCode: "", taskArea: "", id: crypto.randomUUID(), seq: nextSeq(), kind: "fix", state: "wait", at: new Date().toISOString(), tries: 0, fixed });
  changed();
}
export const pendingCount = (items: OutItem[]) => items.filter((i) => i.state === "wait").length;

/* ---------- sending ---------- */
async function sendOne(it: OutItem): Promise<void> {
  if (it.kind === "start" && it.start) { await startWork(it.taskId, it.start.fix, it.start.sessionId, it.at); return; }
  if (it.kind === "stop" && it.stop) { await stopWork(it.stop.sessionId, it.stop.stopKind, it.stop.fix, it.at); return; }
  if (it.kind === "fix" && it.fixed) { await resendInstallation({ installationId: it.fixed.installationId, clientId: it.fixed.clientId, userId: it.userId, fields: it.fixed.fields, photos: it.fixed.photos }); return; }
  if (it.kind === "meter" && it.meter) { await sendInstallation({ ...it.meter, userId: it.userId, taskId: it.taskId, capturedAt: it.at }); return; }
}
const isNetwork = (e: unknown) => (e instanceof SendFailed && e.kind === "network") || (e instanceof WorkFailed && e.kind === "network")
  || (!(e instanceof SendFailed) && !(e instanceof WorkFailed));

/** Send what waits, oldest first. A network failure stops the run (tried again later); a refusal marks that one item and goes on. */
export async function flush(userId: string): Promise<void> {
  if (busy || !navigator.onLine) return;
  const run = async () => {
    busy = true; emit();
    let sent = 0;
    try {
      for (const it of await listOutbox(userId)) {
        if (it.state === "bad") continue;
        try { await sendOne(it); await tx("outbox", "readwrite", (s) => s.delete(it.id)); sent++; sentTick++; }
        catch (e) {
          if (isNetwork(e)) { await put({ ...it, tries: it.tries + 1 }); break; }
          const k = e instanceof SendFailed ? (e.kind === "duplicate" ? "duplicate" : "refused") : (e as WorkFailed).kind === "gone" ? "gone" : "work";
          await put({ ...it, state: "bad", tries: it.tries + 1, reasonKind: k, reason: e instanceof SendFailed ? e.detail : (e as WorkFailed).kind });
        }
        emit();
      }
    } finally {
      busy = false;
      if (sent) lastSent = { n: sent, at: Date.now() };
      changed();
    }
  };
  // One tab at a time (the ids make a double send harmless anyway).
  if (navigator.locks) await navigator.locks.request("mo-outbox", { ifAvailable: true }, async (lock) => { if (lock) await run(); });
  else await run();
}

/* ---------- the task's area, kept on the phone ---------- */
type Area = { id: string; at: number; transformers: TaskTransformer[]; customers: AreaCustomer[] };
const AREA_FRESH_MS = 6 * 3600_000;

/** Keep a task's transformers and nearby customers on the phone (does nothing when they are fresh or there is no internet). */
export async function keepTaskArea(taskId: string, force = false): Promise<void> {
  if (!navigator.onLine) return;
  try {
    const old = await tx<Area | undefined>("area", "readonly", (s) => s.get(taskId));
    if (!force && old && Date.now() - old.at < AREA_FRESH_MS) return;
    const [transformers, cust] = await Promise.all([serverTransformers(taskId), supabase.rpc("form_task_customers", { p_task: taskId })]);
    if (cust.error) throw cust.error;
    await tx("area", "readwrite", (s) => s.put({ id: taskId, at: Date.now(), transformers, customers: cust.data as AreaCustomer[] } satisfies Area));
  } catch { /* the form still works online; offline it uses what was kept earlier */ }
}
const readArea = async (taskId: string) => { try { return (await tx<Area | undefined>("area", "readonly", (s) => s.get(taskId))) ?? null; } catch { return null; } };

/** The task's transformers: from the database, or from the phone's copy. */
export async function areaTransformers(taskId: string): Promise<TaskTransformer[]> {
  if (navigator.onLine) { try { return await serverTransformers(taskId); } catch { /* fall back to the copy */ } }
  return (await readArea(taskId))?.transformers ?? [];
}
/** The customers nearest to the phone: from the database, or from the phone's copy. */
export async function areaNear(taskId: string, lat: number, lng: number): Promise<NearCustomer[]> {
  if (navigator.onLine) { try { return await serverNear(lat, lng); } catch { /* fall back to the copy */ } }
  const a = await readArea(taskId);
  return (a ? nearestCustomers(a.customers, { lat, lng }) : []) as NearCustomer[];
}
export async function areaFind(taskId: string, q: string, at: Fix | null): Promise<NearCustomer[]> {
  if (navigator.onLine) { try { return await serverFind(q, at); } catch { /* fall back to the copy */ } }
  const a = await readArea(taskId);
  return (a ? findCustomers(a.customers, q, at) : []) as NearCustomer[];
}
/** Do we hold a copy of this task's area? */
export async function hasArea(taskId: string): Promise<boolean> { return !!(await readArea(taskId)); }

export const PHOTO_KEYS = PHOTOS.map((p) => p.key);
export type { OutKind, OutState };
