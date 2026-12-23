import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useLanguage } from "@/i18n/LanguageContext";
import { loadMapData } from "@/data/map";
import { surveyColor, type Survey } from "@/data/surveys";
import { buildModel, customerPoints, empty, MAP_COLORS, type Model } from "@/pages/map/mapModel";
import { addIcons, addLayers, setBase, setLabelLang, STREETS_STYLE } from "@/pages/map/mapStyle";

// The bill collector survey on a map (2026-12-22): the houses of the network file in grey, each survey as a point
// coloured by its result (تجاوز red, غير مطابق gold, مطابق green), and the phone's location. Used by the collector's
// page and the office's Surveys page. Colours (2026-12-22): تجاوز red, غير نظامي orange, نظامي grey, green = a meter
// installed there; houses not surveyed yet are small white dots. Loaded only with those pages (its own chunk, like the Map page).

try { if (maplibregl.getRTLTextPluginStatus() === "unavailable") void maplibregl.setRTLTextPlugin("/maplibre/mapbox-gl-rtl-text.js", true); } catch { /* already set */ }

type Me = { lat: number; lng: number; acc: number } | null;
type Props = { surveys: Survey[]; houses: boolean; me: Me; selected: string | null; onPick: (id: string) => void; className?: string; follow?: boolean };

export default function SurveyMap({ surveys, houses, me, selected, onPick, className = "", follow = false }: Props) {
  const { t, lang } = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const pick = useRef(onPick); pick.current = onPick;
  const [ready, setReady] = useState(false);
  const [model, setModel] = useState<Model | null>(null);
  const [base, setBaseMap] = useState<"streets" | "sat">(() => (localStorage.getItem("mo-sv-base") === "sat" ? "sat" : "streets"));

  // The houses: the same points the Map page keeps on the device (fast after the first time).
  useEffect(() => {
    let live = true;
    loadMapData((d) => { if (live) setModel(buildModel(d, [])); }).then((d) => { if (live) setModel(buildModel(d, [])); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const geo = useMemo<GeoJSON.FeatureCollection>(() => ({
    type: "FeatureCollection",
    features: surveys.map((s) => ({ type: "Feature", properties: { id: s.id, r: surveyColor(s) },
      geometry: { type: "Point", coordinates: [s.longitude, s.latitude] } })),
  }), [surveys]);

  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current, style: STREETS_STYLE, center: [44.656, 33.747], zoom: 14, minZoom: 9, maxZoom: 19.5,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, attributionControl: { compact: true }, fadeDuration: 150,
    });
    map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
    mapRef.current = map;
    map.on("load", () => {
      addIcons(map); addLayers(map);
      map.setPaintProperty("cu", "circle-color", "#ffffff");
      map.setPaintProperty("cu", "circle-stroke-width", ["interpolate", ["linear"], ["zoom"], 11, 0.4, 14, 0.9, 17, 1.4]);
      map.setPaintProperty("cu", "circle-stroke-opacity", 0.6);
      map.setPaintProperty("cu", "circle-radius", ["interpolate", ["linear"], ["zoom"], 11, 1.2, 14, 2.2, 16, 3.4, 18, 5]);
      map.addSource("sv", { type: "geojson", data: empty() });
      map.addLayer({ id: "sv", type: "circle", source: "sv", paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 6.5, 17, 9.5, 19, 12],
        "circle-color": ["match", ["get", "r"], "tajawuz", MAP_COLORS.back, "not_nizami", MAP_COLORS.irr, "nizami", MAP_COLORS.not, "done", MAP_COLORS.ok, MAP_COLORS.not],
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 1.2, 15, 2], "circle-stroke-color": "#ffffff",
      } }, "me-acc");
      map.addLayer({ id: "sv-sel", type: "circle", source: "sv", filter: ["==", ["get", "id"], ""], paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 9, 17, 17], "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-width": 3, "circle-stroke-color": MAP_COLORS.link,
      } }, "me-acc");
      map.on("click", "sv", (e) => { const id = e.features?.[0]?.properties?.id; if (id) pick.current(String(id)); });
      map.on("mouseenter", "sv", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "sv", () => { map.getCanvas().style.cursor = ""; });
      setReady(true);
    });
    map.on("styleimagemissing", () => addIcons(map));
    return () => { map.remove(); mapRef.current = null; setReady(false); };
  }, []);

  useEffect(() => { const map = mapRef.current; if (map && ready) (map.getSource("sv") as maplibregl.GeoJSONSource).setData(geo); }, [ready, geo]);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    (map.getSource("cu") as maplibregl.GeoJSONSource).setData(houses && model ? customerPoints(model) : empty());
  }, [ready, houses, model]);
  useEffect(() => { const map = mapRef.current; if (map && ready) map.setFilter("sv-sel", ["==", ["get", "id"], selected ?? ""]); }, [ready, selected]);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    setBase(map, base);
    map.setPaintProperty("cu", "circle-stroke-color", MAP_COLORS.link); // setBase makes it white; white dots need an outline
    try { localStorage.setItem("mo-sv-base", base); } catch { /* this visit only */ }
  }, [ready, base]);
  useEffect(() => { const map = mapRef.current; if (map && ready) setLabelLang(map, lang); }, [ready, lang]);

  // My location: a dot and its accuracy circle (redrawn as the zoom changes the circle's size).
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const draw = () => {
      const src = map.getSource("me") as maplibregl.GeoJSONSource;
      if (!me) { src.setData(empty()); return; }
      const mpp = 156543.03392 * Math.cos((me.lat * Math.PI) / 180) / 2 ** map.getZoom();
      const pt = { type: "Point" as const, coordinates: [me.lng, me.lat] };
      src.setData({ type: "FeatureCollection", features: [
        { type: "Feature", geometry: pt, properties: { k: "acc", px: Math.min(200, me.acc / mpp) } },
        { type: "Feature", geometry: pt, properties: { k: "dot" } },
      ] });
    };
    draw(); map.on("zoom", draw);
    return () => { map.off("zoom", draw); };
  }, [ready, me]);

  // Where to look first: my location (the collector), else the surveys, else the whole network.
  const placed = useRef(false);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || placed.current) return;
    if (follow && me) { placed.current = true; map.jumpTo({ center: [me.lng, me.lat], zoom: 17 }); return; }
    if (!follow && surveys.length) {
      placed.current = true;
      const lng = surveys.map((s) => s.longitude), lat = surveys.map((s) => s.latitude);
      map.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 60, maxZoom: 17, duration: 0 });
      return;
    }
    if (model && !follow) { placed.current = true; const b = model.bounds; map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 30, duration: 0 }); }
  }, [ready, me, surveys, model, follow]);
  const recenter = () => { const map = mapRef.current; if (map && me) map.easeTo({ center: [me.lng, me.lat], zoom: Math.max(map.getZoom(), 17) }); };

  return (
    <div className={`relative overflow-hidden bg-paper-2 ${className}`}>
      <div ref={box} className="h-full w-full" />
      <div className="absolute end-2.5 top-2.5 flex flex-col gap-1.5">
        {(["streets", "sat"] as const).map((b) => (
          <button key={b} type="button" onClick={() => setBaseMap(b)} aria-pressed={base === b}
            className={`rounded-[10px] px-3 py-1.5 text-[12px] font-semibold shadow-float ${base === b ? "bg-navy text-white" : "bg-paper text-ink"}`}>
            {t(b === "sat" ? "mpSat" : "mpStreets")}
          </button>
        ))}
        {me && <button type="button" onClick={recenter} aria-label={t("svMe")} className="grid h-9 w-9 place-items-center self-end rounded-[10px] bg-paper text-ink shadow-float">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
        </button>}
      </div>
    </div>
  );
}
