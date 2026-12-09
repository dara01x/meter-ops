import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import maplibregl, { type Map as MLMap, type MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePerson } from "@/app/session";
import { Icon } from "@/components/ui/Icon";
import { loadInstallations, loadMapData, type MapData, type MapInstallation } from "@/data/map";
import {
  buildModel, customerPoints, transformerPoints, installationPoints, feederArea, feederPoints,
  boundsOf, empty, parseSel, selKey, parseView, viewKey, type BaseMap, type ColorMode, type Model, type Sel, type Shown,
} from "./mapModel";
import { addIcons, addLayers, paintPoints, setBase, setLabelLang, STREETS_STYLE } from "./mapStyle";
import { MapPanel } from "./MapPanel";
import { MapSearch, FeederMenu } from "./MapSearch";
import { LayersCard, Legend } from "./MapControls";

// Phase 8: the whole network on one map. The map library loads only with this page (see App.tsx).
// The choice and the view live in the address (?s=t:131&v=lat,lng,zoom), so a link opens the same thing.

// Arabic street names need the right-to-left plugin; kept on our own site, loaded only when a label needs it.
try { if (maplibregl.getRTLTextPluginStatus() === "unavailable") void maplibregl.setRTLTextPlugin("/maplibre/mapbox-gl-rtl-text.js", true); } catch { /* already set */ }

const PREFS = "mo-map";
type Prefs = { base: BaseMap; mode: ColorMode; shown: Shown };
function readPrefs(): Prefs {
  const d: Prefs = { base: "streets", mode: "prog", shown: { tr: true, cu: true, inst: true } };
  try { const p = JSON.parse(localStorage.getItem(PREFS) ?? "null") as Partial<Prefs> | null; return p ? { ...d, ...p, mode: p.mode === "kind" ? "kind" : "prog", shown: { ...d.shown, ...p.shown } } : d; } catch { return d; }
}

export default function MapPage() {
  const { t, lang } = useLanguage();
  const [sp, setSp] = useSearchParams();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false); // style + our layers added
  const [model, setModel] = useState<Model | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Installed meters are the mini form's records: only the administrator and the office may read them today.
  const { role } = usePerson();
  const seesInstalls = role === "admin" || role === "reviewer";
  const [savedPrefs, setPrefs] = useState<Prefs>(readPrefs);
  const prefs: Prefs = seesInstalls ? savedPrefs : { ...savedPrefs, mode: "kind", shown: { ...savedPrefs.shown, inst: false } };
  const [layersOpen, setLayersOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [me, setMe] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const watch = useRef<number | null>(null);
  const sel = useMemo(() => parseSel(sp.get("s")), [sp]);
  const firstView = useRef(parseView(sp.get("v")));

  const say = useCallback((m: string) => { setToast(m); window.setTimeout(() => setToast((x) => (x === m ? "" : x)), 2600); }, []);
  useEffect(() => { try { localStorage.setItem(PREFS, JSON.stringify(savedPrefs)); } catch { /* kept for this visit only */ } }, [savedPrefs]);

  // The address: replace (not push) while the map moves, push when something is chosen.
  const setSel = useCallback((s: Sel | null) => {
    setSp((p) => { const n = new URLSearchParams(p); const k = selKey(s); if (k) n.set("s", k); else n.delete("s"); return n; });
  }, [setSp]);

  /* ---------- data: the points first (from the device when kept there), the installed meters as they come ---------- */
  useEffect(() => {
    let on = true; setFailed(false);
    let points: MapData | null = null, inst: MapInstallation[] = [];
    const show = () => { if (on && points) setModel(buildModel(points, inst)); };
    loadInstallations().then((i) => { inst = i; show(); }).catch(() => {});
    loadMapData((fresh) => { points = fresh; show(); })
      .then((d) => { points = d; show(); })
      .catch(() => on && setFailed(true));
    return () => { on = false; };
  }, [attempt]);

  /* ---------- the map ---------- */
  useEffect(() => {
    if (!box.current) return;
    const v = firstView.current;
    const map = new maplibregl.Map({
      container: box.current, style: STREETS_STYLE,
      center: v ? [v.lng, v.lat] : [44.656, 33.747], zoom: v ? v.zoom : 13,
      minZoom: 10, maxZoom: 19.5, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0,
      attributionControl: { compact: true }, fadeDuration: 150, cooperativeGestures: false,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    mapRef.current = map;
    map.on("load", () => { addIcons(map); addLayers(map); setReady(true); });
    map.on("styleimagemissing", () => addIcons(map));
    return () => { map.remove(); mapRef.current = null; setReady(false); };
  }, []);

  // Points go in once the data is there; the first opening fits the whole network.
  const fitted = useRef(false);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || !model) return;
    (map.getSource("cu") as maplibregl.GeoJSONSource).setData(customerPoints(model));
    (map.getSource("tr") as maplibregl.GeoJSONSource).setData(transformerPoints(model));
    (map.getSource("in") as maplibregl.GeoJSONSource).setData(installationPoints(model.inst));
    const [w, s, e, n] = model.bounds;
    map.setMaxBounds([[w - 0.25, s - 0.2], [e + 0.25, n + 0.2]]); // the area and a margin, so nobody gets lost
    if (!fitted.current && !firstView.current && !sel) map.fitBounds([[w, s], [e, n]], { padding: 40, duration: 0 });
    fitted.current = true;
  }, [ready, model]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const map = mapRef.current; if (map && ready) setBase(map, prefs.base); }, [ready, prefs.base]);
  useEffect(() => { const map = mapRef.current; if (map && ready) setLabelLang(map, lang); }, [ready, lang]);

  /* ---------- what is chosen: fade the rest, draw its links or outline, fly to it ---------- */
  const flownTo = useRef<string | null>(null);
  const settled = useRef(false); // the first move after opening (a shared link) is instant, not a long flight
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || !model) return;
    const src = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource;
    const focus: { tr?: number; feeder?: number } = {};
    let area = empty(), ring = empty();
    let target: { center?: [number, number]; zoom?: number; bounds?: [number, number, number, number] } | null = null;
    if (sel?.kind === "t" && model.trIndex.has(sel.id)) {
      const i = model.trIndex.get(sel.id)!; focus.tr = sel.id;
      target = { center: [model.data.tr.lng[i], model.data.tr.lat[i]], zoom: 17 };
    } else if (sel?.kind === "c" && model.cuIndex.has(sel.id)) {
      const i = model.cuIndex.get(sel.id)!, c: [number, number] = [model.data.cu.lng[i], model.data.cu.lat[i]];
      ring = point(c); target = { center: c, zoom: 17.5 };
    } else if (sel?.kind === "f" && model.byFeeder.has(sel.id)) {
      focus.feeder = sel.id; area = feederArea(model, sel.id);
      target = { bounds: boundsOf(feederPoints(model, sel.id)) ?? undefined };
    } else if (sel?.kind === "i") {
      const m = model.inst.find((x) => x.id === sel.id);
      if (m) { ring = point([m.lng, m.lat]); target = { center: [m.lng, m.lat], zoom: 17.5 }; }
    }
    src("fd").setData(area); src("sel").setData(ring);
    paintPoints(map, prefs.mode, prefs.shown, focus);
    const k = selKey(sel), instant = !settled.current;
    settled.current = true;
    if (target && flownTo.current !== k) {
      const phone = window.innerWidth < 768;
      const padding = phone ? { top: 120, bottom: Math.round(window.innerHeight * 0.45), left: 30, right: 30 } : { top: 80, bottom: 60, left: 60, right: 60 };
      // The details panel covers one side on a computer: keep the point clear of it.
      if (!phone) { if (document.documentElement.dir === "rtl") padding.left += 340; else padding.right += 340; }
      // The point is centred in the free part of the screen (an offset, so the map keeps no padding).
      const W = map.getCanvas().clientWidth, H = map.getCanvas().clientHeight;
      const offset: [number, number] = [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2];
      const cam = target.bounds
        ? map.cameraForBounds([[target.bounds[0], target.bounds[1]], [target.bounds[2], target.bounds[3]]], { padding, maxZoom: 17.2 })
        : { center: target.center, zoom: Math.max(map.getZoom(), target.zoom ?? 17) };
      if (cam && W > 0 && H > 0) map.easeTo({ center: cam.center, zoom: cam.zoom, offset: target.bounds ? [0, 0] : offset, duration: instant ? 0 : 700 });
    }
    flownTo.current = k;
    if (sel && !target && !(sel.kind === "i" && !model.inst.length)) say(t("mpNotFound"));
  }, [ready, model, sel, prefs.mode, prefs.shown]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- taps and the address ---------- */
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const onClick = (e: maplibregl.MapMouseEvent) => {
      const r = 12, b: [maplibregl.PointLike, maplibregl.PointLike] = [[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]];
      const layers = ["tr", "tr-sel", "in", "cu"].filter((l) => map.getLayer(l) && map.getLayoutProperty(l, "visibility") !== "none");
      const hits = map.queryRenderedFeatures(b, { layers });
      const near = (f: MapGeoJSONFeature) => { const p = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]); return Math.hypot(p.x - e.point.x, p.y - e.point.y); };
      const best = (ids: string[]) => hits.filter((f) => ids.includes(f.layer.id)).sort((a, z) => near(a) - near(z))[0];
      const f = best(["tr", "tr-sel"]) ?? best(["in"]) ?? best(["cu"]);
      setLayersOpen(false);
      if (!f) return;
      if (f.layer.id === "in") setSel({ kind: "i", id: String(f.properties.id) });
      else setSel({ kind: f.layer.id === "cu" ? "c" : "t", id: Number(f.id) });
    };
    let raf = 0;
    const onMove = (e: maplibregl.MapMouseEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const layers = ["tr", "in", "cu"].filter((l) => map.getLayoutProperty(l, "visibility") !== "none");
        const hit = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers }).length > 0;
        map.getCanvas().style.cursor = hit ? "pointer" : "";
      });
    };
    let timer = 0;
    const onMoveEnd = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const c = map.getCenter(), v = viewKey(c.lat, c.lng, map.getZoom());
        const url = new URL(window.location.href); url.searchParams.set("v", v);
        window.history.replaceState(window.history.state, "", url.toString());
      }, 300);
    };
    map.on("click", onClick); map.on("mousemove", onMove); map.on("moveend", onMoveEnd);
    return () => { map.off("click", onClick); map.off("mousemove", onMove); map.off("moveend", onMoveEnd); cancelAnimationFrame(raf); window.clearTimeout(timer); };
  }, [ready, setSel]);

  /* ---------- my location ---------- */
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    if (!me) { (map.getSource("me") as maplibregl.GeoJSONSource).setData(empty()); return; }
    const mpp = 156543.03392 * Math.cos((me.lat * Math.PI) / 180) / 2 ** map.getZoom(); // metres per pixel
    (map.getSource("me") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: [
      { type: "Feature", properties: { k: "acc", px: Math.min(200, Math.max(8, me.acc / mpp)) }, geometry: { type: "Point", coordinates: [me.lng, me.lat] } },
      { type: "Feature", properties: { k: "dot" }, geometry: { type: "Point", coordinates: [me.lng, me.lat] } }] });
  }, [ready, me]);
  useEffect(() => () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); }, []);
  const locate = () => {
    const map = mapRef.current; if (!map) return;
    if (watch.current !== null) { navigator.geolocation.clearWatch(watch.current); watch.current = null; setMe(null); return; }
    if (!("geolocation" in navigator)) { say(t("mpLocNone")); return; }
    let first = true;
    watch.current = navigator.geolocation.watchPosition((p) => {
      const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      setMe(pos);
      if (first) {
        first = false;
        const b = model?.bounds, inside = !b || (pos.lng > b[0] - 0.05 && pos.lng < b[2] + 0.05 && pos.lat > b[1] - 0.05 && pos.lat < b[3] + 0.05);
        if (inside) map.easeTo({ center: [pos.lng, pos.lat], zoom: Math.max(map.getZoom(), 16.5), duration: 700 }); else say(t("mpLocFar"));
      }
    }, (err) => { say(t(err.code === 1 ? "mpLocDenied" : "mpLocNone")); if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); watch.current = null; setMe(null); },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  };
  const fitAll = () => {
    setSel(null);
    const b = model?.bounds; if (b) mapRef.current?.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 40, duration: 700 });
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(window.location.href); say(t("mpCopied")); } catch { say(t("mpCopyFail")); }
  };

  const loading = !model && !failed;
  return (
    <div className="relative h-full w-full overflow-hidden bg-paper-3 md:rounded-card md:border md:border-line">
      {/* MapLibre makes its container position:relative, so it sits inside a positioned box. */}
      <div className="absolute inset-0"><div ref={box} className="h-full w-full" /></div>

      {/* top: search, feeder, layers */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-20 flex flex-wrap items-start gap-2 md:inset-x-3 md:top-3">
        <div className="pointer-events-auto w-full md:w-[400px]"><MapSearch model={model} onPick={setSel} /></div>
        <div className="pointer-events-auto"><FeederMenu model={model} sel={sel} onPick={setSel} /></div>
        <button type="button" onClick={() => setLayersOpen((o) => !o)} aria-label={t("mpLayers")} title={t("mpLayers")} aria-expanded={layersOpen}
          className={`pointer-events-auto flex h-10 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold shadow-float ${layersOpen ? "border-navy bg-navy text-white" : "border-line bg-paper text-ink"}`}>
          <Icon name="layers" className="h-[17px] w-[17px]" /><span className="hidden sm:inline">{t("mpLayers")}</span>
        </button>
      </div>
      {layersOpen && <LayersCard prefs={prefs} seesInstalls={seesInstalls} onChange={setPrefs} onClose={() => setLayersOpen(false)} />}

      {/* zoom, my location, whole network */}
      <div className="absolute bottom-[132px] end-2.5 z-10 flex flex-col gap-2 md:bottom-4 md:end-3">
        <div className="hidden flex-col overflow-hidden rounded-tile border border-line bg-paper shadow-float md:flex">
          <CtlButton icon="plus" label={t("mpZoomIn")} onClick={() => mapRef.current?.zoomIn()} />
          <CtlButton icon="minus" label={t("mpZoomOut")} onClick={() => mapRef.current?.zoomOut()} border />
        </div>
        <div className="flex flex-col overflow-hidden rounded-tile border border-line bg-paper shadow-float">
          <CtlButton icon="locate" label={t("mpMyLoc")} onClick={locate} on={me !== null} />
          <CtlButton icon="fit" label={t("mpFit")} onClick={fitAll} border />
        </div>
      </div>
      {!(sel && typeof window !== "undefined" && window.innerWidth < 768) && model && <Legend prefs={prefs} model={model} />}

      {sel && model && !layersOpen && <MapPanel model={model} sel={sel} seesInstalls={seesInstalls} onClose={() => setSel(null)} onPick={setSel} onCopy={copyLink} />}

      {toast && <div role="status" className="absolute start-1/2 top-[118px] z-40 max-w-[90%] -translate-x-1/2 rounded-full bg-navy px-4 py-2 text-center text-[12.5px] text-white shadow-float rtl:translate-x-1/2 md:top-16">{toast}</div>}

      {(loading || failed) && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-paper-2/70 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-paper px-6 py-5 text-center shadow-float">
            {failed ? (<>
              <Icon name="alert" className="h-7 w-7 text-bad" />
              <p className="m-0 text-sm">{t("mpFailed")}</p>
              <button type="button" onClick={() => setAttempt((a) => a + 1)} className="rounded-ctl bg-navy px-4 py-2 text-[13px] font-semibold text-white">{t("mpRetry")}</button>
            </>) : (<>
              <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-gold" aria-hidden="true" />
              <p className="m-0 text-sm text-muted">{t("mpLoading")}</p>
            </>)}
          </div>
        </div>
      )}
    </div>
  );
}

function CtlButton({ icon, label, onClick, border, on }: { icon: "plus" | "minus" | "locate" | "fit"; label: string; onClick: () => void; border?: boolean; on?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={on}
      className={`grid h-11 w-11 place-items-center ${border ? "border-t border-line" : ""} ${on ? "text-map-me" : "text-ink"} hover:bg-paper-2`}>
      <Icon name={icon} className="h-[19px] w-[19px]" />
    </button>
  );
}

const point = (c: [number, number]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c } }] });
