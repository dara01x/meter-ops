import type { ExpressionSpecification, Map as MLMap } from "maplibre-gl";
import type { BaseMap, ColorMode, Shown } from "./mapModel";
import { MAP_COLORS } from "./mapModel";

// How the map looks: the base maps, our layers on top, and their colours.

/** Street map: OpenFreeMap's light "Positron" style (free, no key), quiet so the points stand out. */
export const STREETS_STYLE = "https://tiles.openfreemap.org/styles/positron";
/** Satellite photos: Esri World Imagery (free with the credit shown on the map). */
const SAT_TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const SAT_CREDIT = "Imagery © Esri, Maxar, Earthstar Geographics";
export const FONT = ["Noto Sans Bold"];

/** Our layers, bottom to top. */
export const LAYERS = ["fd-area", "fd-line", "cu", "in", "sel-ring", "tr", "tr-sel", "me-acc", "me"] as const;

type Saved = Record<string, { vis: string; paint: Record<string, unknown> }>;
let saved: Saved = {};

/** Adds the satellite source and our layers, once, after the street style has loaded. */
export function addLayers(map: MLMap) {
  const firstLabel = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  map.addSource("sat", { type: "raster", tiles: [SAT_TILES], tileSize: 256, maxzoom: 18, attribution: SAT_CREDIT });
  map.addLayer({ id: "sat", type: "raster", source: "sat", layout: { visibility: "none" }, paint: { "raster-fade-duration": 120 } }, firstLabel);
  // Remember the base map's own look so it can be put back after the satellite view.
  saved = {};
  for (const l of map.getStyle().layers) {
    if (l.id === "sat" || !("source" in l) && l.type !== "background") continue;
    const paint: Record<string, unknown> = {};
    if (l.type === "symbol") for (const k of ["text-color", "text-halo-color", "text-halo-width"]) paint[k] = map.getPaintProperty(l.id, k);
    saved[l.id] = { vis: (map.getLayoutProperty(l.id, "visibility") as string) ?? "visible", paint };
  }

  const fc = { type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection;
  // Points never need detail beyond zoom 16; the map enlarges those tiles itself (faster to build).
  map.addSource("cu", { type: "geojson", data: fc, maxzoom: 16, buffer: 8, tolerance: 0 });
  map.addSource("tr", { type: "geojson", data: fc, maxzoom: 16, buffer: 16 });
  map.addSource("in", { type: "geojson", data: fc, maxzoom: 16 });
  for (const s of ["fd", "sel", "me"]) map.addSource(s, { type: "geojson", data: fc });

  map.addLayer({ id: "fd-area", type: "fill", source: "fd", paint: { "fill-color": ["get", "c"], "fill-opacity": 0.1 } });
  map.addLayer({ id: "fd-line", type: "line", source: "fd", paint: { "line-color": ["get", "c"], "line-width": 2.5, "line-dasharray": [2, 1.5] } });
  map.addLayer({ id: "cu", type: "circle", source: "cu", paint: {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 1.3, 13, 2, 15, 3.4, 17, 6, 19, 9],
    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 14, 0, 15.5, 1, 18, 1.5],
    "circle-stroke-color": "#ffffff",
  } });
  map.addLayer({ id: "in", type: "circle", source: "in", paint: {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 14, 4, 17, 7.5, 19, 10],
    "circle-color": ["match", ["get", "s"], 1, MAP_COLORS.ok, 2, MAP_COLORS.wait, 3, MAP_COLORS.back, MAP_COLORS.not],
    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 15, 2],
    "circle-stroke-color": "#ffffff",
  } });
  map.addLayer({ id: "sel-ring", type: "circle", source: "sel", paint: {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 8, 18, 16], "circle-color": "rgba(0,0,0,0)",
    "circle-stroke-width": 3, "circle-stroke-color": MAP_COLORS.wait,
  } });
  map.addLayer({ id: "tr", type: "symbol", source: "tr", layout: {
    "icon-image": "tr-icon", "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.28, 13, 0.38, 15, 0.6, 17, 0.9], "icon-allow-overlap": true, "icon-ignore-placement": true,
    "text-field": ["step", ["zoom"], "", 15, ["get", "code"]], "text-font": FONT, "text-size": 11.5, "text-offset": [0, 1.25], "text-anchor": "top", "text-optional": true,
    "symbol-sort-key": 1,
  }, paint: { "text-color": MAP_COLORS.link, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
  map.addLayer({ id: "tr-sel", type: "symbol", source: "tr", filter: ["==", ["id"], -1], layout: {
    "icon-image": "tr-icon-sel", "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.7, 16, 1], "icon-allow-overlap": true, "icon-ignore-placement": true,
    "text-field": ["get", "code"], "text-font": FONT, "text-size": 13, "text-offset": [0, 1.4], "text-anchor": "top", "text-allow-overlap": true,
  }, paint: { "text-color": MAP_COLORS.link, "text-halo-color": "#ffffff", "text-halo-width": 2 } });
  map.addLayer({ id: "me-acc", type: "circle", source: "me", filter: ["==", ["get", "k"], "acc"], paint: {
    "circle-radius": ["get", "px"], "circle-color": MAP_COLORS.me, "circle-opacity": 0.12, "circle-stroke-color": MAP_COLORS.me, "circle-stroke-opacity": 0.3, "circle-stroke-width": 1 } });
  map.addLayer({ id: "me", type: "circle", source: "me", filter: ["==", ["get", "k"], "dot"], paint: {
    "circle-radius": 7, "circle-color": MAP_COLORS.me, "circle-stroke-width": 3, "circle-stroke-color": "#ffffff" } });
}

/** The transformer icons: a rounded gold square (navy when chosen), drawn once at double size. */
export function addIcons(map: MLMap) {
  const make = (fill: string, ring: string, size: number) => {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d")!, pad = size * 0.16, s = size - pad * 2, r = size * 0.16;
    g.shadowColor = "rgba(5,30,57,.35)"; g.shadowBlur = size * 0.1; g.shadowOffsetY = size * 0.04;
    g.beginPath(); g.roundRect(pad, pad, s, s, r); g.fillStyle = ring; g.fill();
    g.shadowColor = "transparent";
    const b = size * 0.075; g.beginPath(); g.roundRect(pad + b, pad + b, s - 2 * b, s - 2 * b, r * 0.7); g.fillStyle = fill; g.fill();
    // three short lines: the windings
    g.strokeStyle = ring; g.lineWidth = size * 0.045; g.lineCap = "round";
    for (const k of [0.38, 0.5, 0.62]) { g.beginPath(); g.moveTo(size * 0.36, size * k); g.lineTo(size * 0.64, size * k); g.stroke(); }
    return g.getImageData(0, 0, size, size);
  };
  if (!map.hasImage("tr-icon")) map.addImage("tr-icon", make(MAP_COLORS.wait, "#ffffff", 48), { pixelRatio: 2 });
  if (!map.hasImage("tr-icon-sel")) map.addImage("tr-icon-sel", make(MAP_COLORS.link, MAP_COLORS.wait, 64), { pixelRatio: 2 });
}

/** Streets or satellite. The satellite view keeps the street names on top (white, easy to read on photos). */
export function setBase(map: MLMap, base: BaseMap) {
  const sat = base === "sat";
  map.setLayoutProperty("sat", "visibility", sat ? "visible" : "none");
  for (const [id, s] of Object.entries(saved)) {
    const l = map.getLayer(id); if (!l) continue;
    if (l.type === "symbol") {
      map.setPaintProperty(id, "text-color", sat ? "#ffffff" : s.paint["text-color"] ?? undefined);
      map.setPaintProperty(id, "text-halo-color", sat ? "rgba(0,0,0,0.75)" : s.paint["text-halo-color"] ?? undefined);
      map.setPaintProperty(id, "text-halo-width", sat ? 1.4 : s.paint["text-halo-width"] ?? undefined);
    } else if (l.type !== "background") map.setLayoutProperty(id, "visibility", sat ? "none" : s.vis);
  }
  const halo = sat ? "rgba(0,0,0,0.8)" : "#ffffff", ink = sat ? "#ffffff" : MAP_COLORS.link;
  for (const id of ["tr", "tr-sel"]) { map.setPaintProperty(id, "text-color", ink); map.setPaintProperty(id, "text-halo-color", halo); }
  map.setPaintProperty("cu", "circle-stroke-color", sat ? "rgba(255,255,255,0.85)" : "#ffffff");
}

/** Street and place names in the language on screen (Arabic names where the map has them). */
export function setLabelLang(map: MLMap, lang: "ar" | "en") {
  const field: ExpressionSpecification = lang === "ar"
    ? ["coalesce", ["get", "name:ar"], ["get", "name"], ["get", "name:latin"]]
    : ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
  for (const l of map.getStyle().layers) {
    if (l.type !== "symbol" || !("source" in l) || l.source !== "openmaptiles") continue;
    const cur = JSON.stringify(map.getLayoutProperty(l.id, "text-field") ?? "");
    if (cur.includes("name")) map.setLayoutProperty(l.id, "text-field", field);
  }
}

/** The customers' colour: by installation, or by kind (regular or encroachment). */
export function customerColor(mode: ColorMode): ExpressionSpecification {
  if (mode === "kind") return ["case", ["==", ["get", "k"], 1], MAP_COLORS.reg, MAP_COLORS.enc];
  return ["match", ["get", "s"], 1, MAP_COLORS.ok, 2, MAP_COLORS.wait, 3, MAP_COLORS.back, MAP_COLORS.not];
}

/** Colours, what is shown, and the other feeders' transformers faded when a feeder is chosen.
 *  (Customers are never faded by transformer or feeder: their link in the engineer's file is not real yet.) */
export function paintPoints(map: MLMap, mode: ColorMode, shown: Shown, focus: { tr?: number; feeder?: number }) {
  const fade = (on: ExpressionSpecification | null, low: number): ExpressionSpecification | number => (on ? ["case", on, 1, low] : 1);
  map.setPaintProperty("cu", "circle-color", customerColor(mode));
  const trOn: ExpressionSpecification | null = focus.feeder !== undefined ? ["==", ["get", "fid"], focus.feeder] : null;
  map.setPaintProperty("tr", "icon-opacity", fade(trOn, 0.3));
  map.setPaintProperty("tr", "text-opacity", fade(trOn, 0.3));
  map.setLayoutProperty("cu", "visibility", shown.cu ? "visible" : "none");
  map.setLayoutProperty("tr", "visibility", shown.tr ? "visible" : "none");
  map.setLayoutProperty("in", "visibility", shown.inst ? "visible" : "none");
  // Coloured by installation, a matched meter is already its customer's colour: draw only the unmatched ones.
  map.setFilter("in", mode === "prog" && shown.cu ? ["==", ["get", "m"], 0] : null);
  map.setFilter("tr-sel", ["==", ["id"], focus.tr ?? -1]);
}
