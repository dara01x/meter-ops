import { supabase } from "./supabase";

// The map (phase 8). All points come from one database function, packed in columns (see the migration
// 20261209120000_network_map.sql), and are kept on the device until the network data changes.

export type MapFeeder = { id: number; number: string; name: string };
export type InstallStatus = "pending" | "approved" | "returned";
export type MapInstallation = { id: string; code: string; status: InstallStatus; lat: number; lng: number; customerId: number | null; at: string };

/** Everything the map draws. Arrays are parallel: index i of each column is the same point. */
export type MapData = {
  feeders: MapFeeder[];
  tr: { id: Int32Array; feeder: Int32Array; code: string[]; lat: Float64Array; lng: Float64Array };
  cu: { id: Int32Array; tr: Int32Array; lat: Float64Array; lng: Float64Array; regular: Uint8Array };
};

type Packed = {
  base: [number | null, number | null];
  feeders: [number, string, string][];
  transformers: { id: number[]; f: (number | null)[]; code: string[]; y: number[]; x: number[] };
  customers: { id: number[]; t: number[]; y: number[]; x: number[]; k: string };
};

/** Turns the packed answer back into numbers: positions are micro-degrees from the base corner;
 *  customer ids, transformers and positions are differences from the row before. */
export function unpack(p: Packed): MapData {
  const lat0 = p.base[0] ?? 0, lng0 = p.base[1] ?? 0;
  const T = p.transformers;
  const tr = { id: Int32Array.from(T.id), feeder: Int32Array.from(T.f, (f) => f ?? 0), code: T.code,
    lat: Float64Array.from(T.y, (y) => lat0 + y / 1e6), lng: Float64Array.from(T.x, (x) => lng0 + x / 1e6) };
  const C = p.customers, m = C.id.length;
  const cu = { id: new Int32Array(m), tr: new Int32Array(m), lat: new Float64Array(m), lng: new Float64Array(m), regular: new Uint8Array(m) };
  let id = 0, t = 0, y = 0, x = 0;
  for (let i = 0; i < m; i++) {
    id += C.id[i]; t += C.t[i]; y += C.y[i]; x += C.x[i];
    cu.id[i] = id; cu.tr[i] = t; cu.lat[i] = lat0 + y / 1e6; cu.lng[i] = lng0 + x / 1e6; cu.regular[i] = C.k.charCodeAt(i) === 114 ? 1 : 0; // "r"
  }
  return { feeders: p.feeders.map(([fid, number, name]) => ({ id: fid, number, name })), tr, cu };
}

/* ---------- kept on the device (IndexedDB), so the second opening is instant ---------- */
const DB = "meter-ops-map", STORE = "kv", KEY = "network";
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function cacheGet(): Promise<{ version: string; packed: Packed } | null> {
  try {
    const db = await idb();
    return await new Promise((resolve) => {
      const r = db.transaction(STORE).objectStore(STORE).get(KEY);
      r.onsuccess = () => resolve((r.result as { version: string; packed: Packed } | undefined) ?? null);
      r.onerror = () => resolve(null);
    });
  } catch { return null; }
}
async function cachePut(version: string, packed: Packed) {
  try {
    const db = await idb();
    db.transaction(STORE, "readwrite").objectStore(STORE).put({ version, packed }, KEY);
  } catch { /* not kept: it is read from the database next time */ }
}

/** The network's points. A copy kept on the device is shown at once; the database is asked in the
 *  background whether the network changed, and `onFresh` gets the new points if it did. */
export async function loadMapData(onFresh?: (d: MapData) => void): Promise<MapData> {
  const cached = await cacheGet();
  const points = async () => {
    const { data, error } = await supabase.rpc("network_map_points");
    if (error) throw error;
    return data as Packed; // kept packed on the device: smaller, and plain data for IndexedDB
  };
  const version = async () => { const v = await supabase.rpc("network_map_version"); return v.error ? null : (v.data as string); };
  if (cached) {
    void version().then(async (v) => {
      if (!v || v === cached.version) return;
      const p = await points(); void cachePut(v, p); onFresh?.(unpack(p));
    }).catch(() => {});
    return unpack(cached.packed);
  }
  const [v, p] = await Promise.all([version(), points()]);
  if (v) void cachePut(v, p);
  return unpack(p);
}

/** The installed meters (the mini form's records) the person may see, read fresh each time. */
export async function loadInstallations(): Promise<MapInstallation[]> {
  const { data, error } = await supabase.rpc("map_installations");
  if (error) throw error;
  return (data as [string, string, InstallStatus, number, number, number | null, string][]).map(([id, code, status, lat, lng, customerId, at]) => ({ id, code, status, lat: Number(lat), lng: Number(lng), customerId, at }));
}

/* ---------- read on tap ---------- */
export type MapCustomer = { id: number; kind: "regular" | "encroachment"; name: string | null; account_no: string | null; meter_no: string | null; phone: string | null; category: string | null; latitude: number | null; longitude: number | null; transformer_id: number | null; needs_check: string | null };
export async function getCustomer(id: number): Promise<MapCustomer | null> {
  const { data, error } = await supabase.from("customers")
    .select("id, kind, name, account_no, meter_no, phone, category, latitude, longitude, transformer_id, needs_check").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as MapCustomer | null;
}
export type MapInstallationDetail = { id: string; task_id: string; status: InstallStatus; team: string | null; customer_name: string | null; customer_account: string | null; new_serial: string | null; meter_type: string | null; submitted_at: string; review_note: string | null };
export async function getInstallation(id: string): Promise<MapInstallationDetail | null> {
  const { data, error } = await supabase.from("installations")
    .select("id, task_id, status, team, customer_name, customer_account, new_serial, meter_type, submitted_at, review_note").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as MapInstallationDetail | null;
}
