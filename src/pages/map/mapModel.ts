import type { MapData, MapInstallation, InstallStatus } from "@/data/map";
import theme from "../../../tailwind.config";

// Plain helpers for the map (no drawing here, so they can be tested): colours, counts, outlines, the address.

const C = (theme.theme.extend.colors as unknown as { map: Record<string, string>; feeder: Record<string, string> });
export const MAP_COLORS = C.map;
export const FEEDER_COLORS = Object.values(C.feeder);

export type ColorMode = "prog" | "kind";
export type BaseMap = "streets" | "sat";
export type Shown = { tr: boolean; cu: boolean; inst: boolean };
/** What is chosen on the map: a transformer, customer, feeder or installed meter. */
export type Sel = { kind: "t" | "c" | "f"; id: number } | { kind: "i"; id: string };

/** Installation status as a small number for the drawing: 0 none, 1 approved, 2 in review, 3 returned. */
export const STATUS_CODE: Record<InstallStatus, number> = { approved: 1, pending: 2, returned: 3 };

export type Counts = { customers: number; regular: number; ok: number; wait: number; back: number };
const zero = (): Counts => ({ customers: 0, regular: 0, ok: 0, wait: 0, back: 0 });

/** Everything worked out once from the points: lookups, counts, and each customer's installation. */
export type Model = {
  data: MapData;
  inst: MapInstallation[]; // every installed meter the person may see
  trIndex: Map<number, number>; cuIndex: Map<number, number>; feederIndex: Map<number, number>;
  status: Uint8Array; // per customer, STATUS_CODE or 0
  instOf: Map<number, MapInstallation>; // customer id → their installed meter
  byTr: Map<number, Counts>; byFeeder: Map<number, Counts & { transformers: number }>;
  bounds: [number, number, number, number]; // west, south, east, north
};

export function buildModel(data: MapData, inst: MapInstallation[]): Model {
  const trIndex = new Map<number, number>(), cuIndex = new Map<number, number>(), feederIndex = new Map<number, number>();
  data.feeders.forEach((f, i) => feederIndex.set(f.id, i));
  data.tr.id.forEach((id, i) => trIndex.set(id, i));
  data.cu.id.forEach((id, i) => cuIndex.set(id, i));
  const instOf = new Map<number, MapInstallation>();
  for (const m of inst) if (m.customerId !== null) instOf.set(m.customerId, m); // newest last, so it wins
  const status = new Uint8Array(data.cu.id.length);
  const byTr = new Map<number, Counts>(), byFeeder = new Map<number, Counts & { transformers: number }>();
  data.tr.id.forEach((id, i) => {
    byTr.set(id, zero());
    const f = data.tr.feeder[i];
    if (!byFeeder.has(f)) byFeeder.set(f, { ...zero(), transformers: 0 });
    byFeeder.get(f)!.transformers++;
  });
  let w = 180, s = 90, e = -180, n = -90;
  for (let i = 0; i < data.cu.id.length; i++) {
    const m = instOf.get(data.cu.id[i]);
    status[i] = m ? STATUS_CODE[m.status] : 0;
    const t = byTr.get(data.cu.tr[i]);
    const ti = trIndex.get(data.cu.tr[i]);
    const f = ti === undefined ? undefined : byFeeder.get(data.tr.feeder[ti]);
    for (const c of [t, f]) {
      if (!c) continue;
      c.customers++; c.regular += data.cu.regular[i];
      if (status[i] === 1) c.ok++; else if (status[i] === 2) c.wait++; else if (status[i] === 3) c.back++;
    }
    const la = data.cu.lat[i], lo = data.cu.lng[i];
    if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la;
  }
  for (let i = 0; i < data.tr.id.length; i++) {
    const la = data.tr.lat[i], lo = data.tr.lng[i];
    if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la;
  }
  return { data, inst, trIndex, cuIndex, feederIndex, status, instOf, byTr, byFeeder, bounds: [w, s, e, n] };
}

type Pt = [number, number];
type FC = GeoJSON.FeatureCollection;

/** One point per customer. Properties are short because there are 32,000 of them. */
export function customerPoints(m: Model): FC {
  const { cu, tr } = m.data, features: GeoJSON.Feature[] = new Array(cu.id.length);
  for (let i = 0; i < cu.id.length; i++) {
    const ti = m.trIndex.get(cu.tr[i]), fid = ti === undefined ? 0 : tr.feeder[ti];
    features[i] = { type: "Feature", id: cu.id[i], geometry: { type: "Point", coordinates: [cu.lng[i], cu.lat[i]] },
      properties: { t: cu.tr[i], fid, f: (m.feederIndex.get(fid) ?? 0) % FEEDER_COLORS.length, k: cu.regular[i], s: m.status[i] } };
  }
  return { type: "FeatureCollection", features };
}
export function transformerPoints(m: Model): FC {
  const { tr } = m.data;
  return { type: "FeatureCollection", features: Array.from(tr.id, (id, i) => ({ type: "Feature", id, geometry: { type: "Point", coordinates: [tr.lng[i], tr.lat[i]] },
    properties: { code: tr.code[i], fid: tr.feeder[i] } })) };
}
export function installationPoints(inst: MapInstallation[]): FC {
  return { type: "FeatureCollection", features: inst.map((x) => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lng, x.lat] },
    properties: { id: x.id, s: STATUS_CODE[x.status], m: x.customerId === null ? 0 : 1 } })) };
}

export const empty = (): FC => ({ type: "FeatureCollection", features: [] });

/** The smallest outline around a set of points (convex hull, monotone chain). */
export function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [], up: Pt[] = [];
  for (const q of p) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** The points of a feeder: its transformers. (Customers are not used: their link to a transformer in the
 *  engineer's file is not a real transformer, see question 9 on the Network page.) */
export function feederPoints(m: Model, feederId: number): Pt[] {
  const pts: Pt[] = [];
  m.data.tr.id.forEach((_, i) => { if (m.data.tr.feeder[i] === feederId) pts.push([m.data.tr.lng[i], m.data.tr.lat[i]]); });
  return pts;
}
export function feederArea(m: Model, feederId: number): FC {
  const h = hull(feederPoints(m, feederId));
  if (h.length < 3) return empty();
  return { type: "FeatureCollection", features: [{ type: "Feature", properties: { c: FEEDER_COLORS[(m.feederIndex.get(feederId) ?? 0) % FEEDER_COLORS.length] },
    geometry: { type: "Polygon", coordinates: [[...h, h[0]]] } }] };
}
export function boundsOf(pts: Pt[]): [number, number, number, number] | null {
  if (!pts.length) return null;
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of pts) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}

/* ---------- the address: ?s=t:131 (or c:…, f:…, i:…) &v=lat,lng,zoom ---------- */
export function parseSel(s: string | null): Sel | null {
  const m = s?.match(/^([tcfi]):(.+)$/);
  if (!m) return null;
  if (m[1] === "i") return /^[0-9a-f-]{36}$/i.test(m[2]) ? { kind: "i", id: m[2] } : null;
  const id = Number(m[2]);
  return Number.isInteger(id) && id > 0 ? { kind: m[1] as "t" | "c" | "f", id } : null;
}
export const selKey = (s: Sel | null) => (s ? `${s.kind}:${s.id}` : null);
export function parseView(v: string | null): { lat: number; lng: number; zoom: number } | null {
  const p = v?.split(",").map(Number);
  if (!p || p.length !== 3 || p.some((x) => !Number.isFinite(x))) return null;
  const [lat, lng, zoom] = p;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && zoom >= 0 && zoom <= 22 ? { lat, lng, zoom } : null;
}
export const viewKey = (lat: number, lng: number, zoom: number) => `${lat.toFixed(5)},${lng.toFixed(5)},${zoom.toFixed(2)}`;

/** Google Maps directions to a point. */
export const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
