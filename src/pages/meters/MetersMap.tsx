import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type ExpressionSpecification, type Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import type { ControlMeter } from "@/data/control";
import { MAP_COLORS } from "@/pages/map/mapModel";
import { addIcons, addLayers, setBase, setLabelLang, STREETS_STYLE } from "@/pages/map/mapStyle";

// Phase 24: the meters on a map, coloured by one of their statuses; an outdated meter has a gold ring.
// Uses the Map page's base maps (streets / satellite). Loaded only when the map view is opened (see MetersPage).

try { if (maplibregl.getRTLTextPluginStatus() === "unavailable") void maplibregl.setRTLTextPlugin("/maplibre/mapbox-gl-rtl-text.js", true); } catch { /* already set */ }

export type ColorBy = "comm" | "hexing" | "issue";
type Props = { rows: ControlMeter[]; colorBy: ColorBy; selected: string | null; fitKey: string; onPick: (id: string) => void };

/** Each status value: its colour and its legend text. */
export const LEGEND: Record<ColorBy, [string, string, StringKey][]> = {
  comm: [["yes", MAP_COLORS.ok, "mtComm1"], ["no", MAP_COLORS.back, "mtComm0"], ["none", MAP_COLORS.not, "mtCommNone"]],
  hexing: [["registered", MAP_COLORS.ok, "mtHxRegistered"], ["refused", MAP_COLORS.back, "mtHxRefused"], ["in_file", MAP_COLORS.reg, "mtHxInFile"], ["not_sent", MAP_COLORS.not, "mtHxNotSent"]],
  issue: [["open", MAP_COLORS.back, "mtIssueOpen"], ["none", MAP_COLORS.not, "mtIssueNone"]],
};
const valueOf = (r: ControlMeter, by: ColorBy) =>
  by === "comm" ? (r.comm === null ? "none" : r.comm ? "yes" : "no") : by === "hexing" ? r.hexing : r.issue_id ? "open" : "none";

/** A usable GPS point (inside Iraq; 0,0 and typing slips are left out). */
export const hasGps = (r: ControlMeter) =>
  r.latitude !== null && r.longitude !== null && r.latitude > 29 && r.latitude < 38 && r.longitude > 38 && r.longitude < 49;

export default function MetersMap({ rows, colorBy, selected, fitKey, onPick }: Props) {
  const { t, lang } = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const pick = useRef(onPick); pick.current = onPick;
  const [ready, setReady] = useState(false);
  const [base, setBaseMap] = useState<"streets" | "sat">(() => (localStorage.getItem("mo-mt-base") === "sat" ? "sat" : "streets"));

  const points = useMemo(() => rows.filter(hasGps), [rows]);
  const geo = useMemo<GeoJSON.FeatureCollection>(() => ({
    type: "FeatureCollection",
    features: points.map((r) => ({ type: "Feature", properties: { id: r.id, v: valueOf(r, colorBy), o: r.outdated ? 1 : 0, n: r.task_id },
      geometry: { type: "Point", coordinates: [r.longitude!, r.latitude!] } })),
  }), [points, colorBy]);

  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current, style: STREETS_STYLE, center: [44.656, 33.747], zoom: 13, minZoom: 9, maxZoom: 19.5,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, attributionControl: { compact: true }, fadeDuration: 150,
    });
    map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
    mapRef.current = map;
    map.on("load", () => {
      addIcons(map); addLayers(map);
      map.addSource("mt", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "mt", type: "circle", source: "mt", paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3.5, 14, 6, 17, 9, 19, 12],
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, ["case", ["==", ["get", "o"], 1], 2, 1.2], 15, ["case", ["==", ["get", "o"], 1], 3.5, 1.5]],
        "circle-stroke-color": ["case", ["==", ["get", "o"], 1], MAP_COLORS.wait, "#ffffff"],
      } });
      map.addLayer({ id: "mt-sel", type: "circle", source: "mt", filter: ["==", ["get", "id"], ""], paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 9, 17, 17], "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-width": 3, "circle-stroke-color": MAP_COLORS.link,
      } });
      map.addLayer({ id: "mt-lbl", type: "symbol", source: "mt", minzoom: 17, layout: {
        "text-field": ["get", "n"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true,
      }, paint: { "text-color": MAP_COLORS.link, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
      map.on("click", "mt", (e) => { const id = e.features?.[0]?.properties?.id; if (id) pick.current(String(id)); });
      map.on("mouseenter", "mt", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "mt", () => { map.getCanvas().style.cursor = ""; });
      setReady(true);
    });
    map.on("styleimagemissing", () => addIcons(map));
    return () => { map.remove(); mapRef.current = null; setReady(false); };
  }, []);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    (map.getSource("mt") as maplibregl.GeoJSONSource).setData(geo);
    const by = LEGEND[colorBy];
    map.setPaintProperty("mt", "circle-color", ["match", ["get", "v"], ...by.flatMap(([v, c]) => [v, c]), MAP_COLORS.not] as unknown as ExpressionSpecification);
  }, [ready, geo, colorBy]);

  // Fit the meters shown when the page opens and when the filters change (not on every refresh).
  const fitted = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || !points.length || fitted.current === fitKey) return;
    const first = fitted.current === null;
    fitted.current = fitKey;
    let w = 180, s = 90, e = -180, n = -90;
    for (const r of points) { w = Math.min(w, r.longitude!); e = Math.max(e, r.longitude!); s = Math.min(s, r.latitude!); n = Math.max(n, r.latitude!); }
    map.fitBounds([[w, s], [e, n]], { padding: 50, maxZoom: 16, duration: first ? 0 : 500 });
  }, [ready, points, fitKey]);

  useEffect(() => { const map = mapRef.current; if (map && ready) map.setFilter("mt-sel", ["==", ["get", "id"], selected ?? ""]); }, [ready, selected]);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    setBase(map, base);
    try { localStorage.setItem("mo-mt-base", base); } catch { /* this visit only */ }
  }, [ready, base]);
  useEffect(() => { const map = mapRef.current; if (map && ready) setLabelLang(map, lang); }, [ready, lang]);

  const noGps = rows.length - points.length;
  return (
    <div className="relative h-[calc(100vh-330px)] min-h-[420px] overflow-hidden rounded-tile border border-line bg-paper-2">
      <div ref={box} className="h-full w-full" />
      <div className="absolute end-2.5 top-2.5 flex flex-col gap-1.5">
        {(["streets", "sat"] as const).map((b) => (
          <button key={b} type="button" onClick={() => setBaseMap(b)} aria-pressed={base === b}
            className={`rounded-[10px] px-3 py-1.5 text-[12px] font-semibold shadow-float ${base === b ? "bg-navy text-white" : "bg-paper text-ink"}`}>
            {t(b === "sat" ? "mpSat" : "mpStreets")}
          </button>
        ))}
      </div>
      <div className="absolute start-2.5 top-2.5 rounded-xl bg-paper/95 px-3 py-2 text-[11.5px] shadow-float">
        {LEGEND[colorBy].map(([v, c, k]) => (
          <div key={v} className="flex items-center gap-2 leading-[1.9]"><i className="inline-block h-2.5 w-2.5 rounded-full border-[1.5px] border-white" style={{ background: c }} />{t(k)}</div>
        ))}
        <div className="flex items-center gap-2 leading-[1.9]"><i className="inline-block h-2.5 w-2.5 rounded-full bg-white" style={{ boxShadow: `0 0 0 2px ${MAP_COLORS.wait}` }} />{t("mtLegendOld")}</div>
        {noGps > 0 && <div className="mt-1 border-t border-line pt-1 text-muted">{t("mtNoGps").replace("{n}", noGps.toLocaleString("en"))}</div>}
      </div>
    </div>
  );
}
