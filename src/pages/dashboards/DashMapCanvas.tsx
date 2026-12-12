import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import maplibregl, { type ExpressionSpecification, type Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { DashMap } from "@/data/dash";
import { MAP_COLORS } from "@/pages/map/mapModel";
import { CAT_COLOR, teamColor, type Show } from "./dashColors";
import { addIcons, addLayers, setBase, setLabelLang, STREETS_STYLE } from "@/pages/map/mapStyle";
import { pointCat, POINT_CATS, RAMP, rampStep } from "./dashModel";

// Phase 29: the meters of the period on the network map, coloured by status or team, over coverage squares (the share of
// the customers in each square that have a meter) and the transformers. Loaded only when the Map tab is opened.

try { if (maplibregl.getRTLTextPluginStatus() === "unavailable") void maplibregl.setRTLTextPlugin("/maplibre/mapbox-gl-rtl-text.js", true); } catch { /* already set */ }

type Picked = { kind: "p"; i: number } | { kind: "t"; id: number } | { kind: "s"; a: number; b: number } | null;
type Props = { m: DashMap; show: Show; byTeam: boolean; teams: string[]; canOpenMeters: boolean; fitKey: string };

const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });

export default function DashMapCanvas({ m, show, byTeam, teams, canOpenMeters, fitKey }: Props) {
  const { t, lang } = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<Picked>(null);
  const [base, setBaseMap] = useState<"streets" | "sat">(() => (localStorage.getItem("mo-db-base") === "sat" ? "sat" : "streets"));
  const pick = useRef(setPicked); pick.current = setPicked;

  const trById = useMemo(() => new Map(m.transformers.map((x) => [x[0], x])), [m]);
  const geo = useMemo(() => {
    const teamIdx = new Map(teams.map((x, i) => [x, i]));
    const points = fc(m.points.flatMap((p, i) => p[4] == null || p[5] == null ? [] : [{
      type: "Feature", properties: { i, c: pointCat(p), g: teamIdx.get(p[3] ?? "") ?? -1, n: p[1] ?? "" },
      geometry: { type: "Point", coordinates: [p[5], p[4]] } } as GeoJSON.Feature]));
    const { lat: dy, lon: dx } = m.cell;
    const squares = fc(m.cells.filter((c) => c[2] > 0).map(([gy, gx, cu, me]) => {
      const s = rampStep(me / cu);
      const y0 = gy * dy, x0 = gx * dx;
      return { type: "Feature", properties: { a: me, b: cu, col: s < 0 ? "#ffffff" : RAMP[s], op: s < 0 ? 0.28 : 0.72 },
        geometry: { type: "Polygon", coordinates: [[[x0, y0], [x0 + dx, y0], [x0 + dx, y0 + dy], [x0, y0 + dy], [x0, y0]]] } } as GeoJSON.Feature;
    }));
    const trs = fc(m.transformers.map((x) => ({ type: "Feature", properties: { id: x[0], u: x[6] > 0 ? 1 : 0 },
      geometry: { type: "Point", coordinates: [x[4], x[3]] } }) as GeoJSON.Feature));
    return { points, squares, trs };
  }, [m, teams]);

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
      for (const s of ["dq", "dt", "dp"]) map.addSource(s, { type: "geojson", data: fc([]) });
      map.addLayer({ id: "dq", type: "fill", source: "dq", paint: { "fill-color": ["get", "col"], "fill-opacity": ["get", "op"], "fill-outline-color": "rgba(255,255,255,0.9)" } });
      map.addLayer({ id: "dt", type: "circle", source: "dt", paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2, 14, 3.5, 17, 6], "circle-color": "#ffffff",
        "circle-stroke-width": ["case", ["==", ["get", "u"], 1], 2, 1.2], "circle-stroke-color": ["case", ["==", ["get", "u"], 1], MAP_COLORS.link, "#7c8a99"],
      } });
      map.addLayer({ id: "dp", type: "circle", source: "dp", paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3.5, 14, 6, 17, 9, 19, 12],
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 15, 1.5], "circle-stroke-color": "#ffffff",
      } });
      map.addLayer({ id: "dp-lbl", type: "symbol", source: "dp", minzoom: 17, layout: {
        "text-field": ["get", "n"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true,
      }, paint: { "text-color": MAP_COLORS.link, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
      map.on("click", (e) => {
        const f = map.queryRenderedFeatures(e.point, { layers: ["dp", "dt", "dq"].filter((l) => map.getLayoutProperty(l, "visibility") !== "none") })[0];
        if (!f) return pick.current(null);
        const p = f.properties ?? {};
        if (f.layer.id === "dp") pick.current({ kind: "p", i: Number(p.i) });
        else if (f.layer.id === "dt") pick.current({ kind: "t", id: Number(p.id) });
        else pick.current({ kind: "s", a: Number(p.a), b: Number(p.b) });
      });
      for (const l of ["dp", "dt"]) {
        map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
      }
      setReady(true);
    });
    map.on("styleimagemissing", () => addIcons(map));
    return () => { map.remove(); mapRef.current = null; setReady(false); };
  }, []);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    (map.getSource("dp") as maplibregl.GeoJSONSource).setData(geo.points);
    (map.getSource("dq") as maplibregl.GeoJSONSource).setData(geo.squares);
    (map.getSource("dt") as maplibregl.GeoJSONSource).setData(geo.trs);
    setPicked(null);
  }, [ready, geo]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const color = byTeam
      ? ["match", ["get", "g"], ...teams.flatMap((_, i) => [i, teamColor(i)]), MAP_COLORS.not]
      : ["match", ["get", "c"], ...POINT_CATS.flatMap((c) => [c, CAT_COLOR[c]]), MAP_COLORS.not];
    map.setPaintProperty("dp", "circle-color", color as unknown as ExpressionSpecification);
  }, [ready, byTeam, teams]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const vis = (on: boolean) => (on ? "visible" : "none");
    map.setLayoutProperty("dp", "visibility", vis(show.points)); map.setLayoutProperty("dp-lbl", "visibility", vis(show.points));
    map.setLayoutProperty("dq", "visibility", vis(show.squares)); map.setLayoutProperty("dt", "visibility", vis(show.trs));
  }, [ready, show]);

  // Fit the meters when the tab opens and when the filters change (not on every refresh).
  const fitted = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || fitted.current === fitKey) return;
    // Meters more than 1 km from any transformer (wrong GPS) are left out of the fit, so one bad position does not shrink the rest.
    const all = m.points.filter((p) => p[4] != null && p[5] != null);
    const near = all.filter((p) => p[12] == null || p[12] <= 1000);
    const pts = near.length ? near : all;
    const use = pts.length ? pts.map((p) => [p[5]!, p[4]!]) : m.transformers.map((x) => [x[4], x[3]]);
    if (!use.length) return;
    const first = fitted.current === null;
    fitted.current = fitKey;
    let w = 180, s = 90, e = -180, n = -90;
    for (const [x, y] of use) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    map.fitBounds([[w, s], [e, n]], { padding: 50, maxZoom: 16, duration: first ? 0 : 500 });
  }, [ready, m, fitKey]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    setBase(map, base);
    try { localStorage.setItem("mo-db-base", base); } catch { /* this visit only */ }
  }, [ready, base]);
  useEffect(() => { const map = mapRef.current; if (map && ready) setLabelLang(map, lang); }, [ready, lang]);

  const card = (() => {
    if (!picked) return null;
    if (picked.kind === "s") return <p className="m-0">{t("dbMpSqPop").replace("{a}", String(picked.a)).replace("{b}", String(picked.b))}</p>;
    if (picked.kind === "t") {
      const x = trById.get(picked.id); if (!x) return null;
      return <><b className="block"><bdi>{x[1]}</bdi>{x[2] && <span className="text-muted"> · <bdi>{x[2]}</bdi></span>}</b>
        <span className="text-muted">{t("dbMpTrPop").replace("{a}", String(x[6])).replace("{b}", x[5] == null ? "—" : String(x[5]))}</span></>;
    }
    const p = m.points[picked.i]; if (!p) return null;
    const cat = pointCat(p), tr = p[11] != null ? trById.get(p[11]) : undefined;
    const state = p[7] === "pending" ? t("dbMpS_pending") : p[7] === "returned" ? t("dbMpS_returned") : t(`dbMpC_${cat}`);
    return <>
      <b className="block"><bdi>{p[1] ?? "—"}</bdi> · <bdi dir="ltr">{p[2] ?? "—"}</bdi></b>
      <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLOR[cat] }} />{state}{p[3] && <span className="text-muted"> · <bdi>{p[3]}</bdi></span>}</span>
      {p[6] != null && <span className={`block ${p[6] > 50 ? "text-warn" : "text-muted"}`}>{t("dbMpAccM").replace("{n}", String(p[6]))}</span>}
      {tr && <span className={`block ${(p[12] ?? 0) > 1000 ? "text-bad" : "text-muted"}`}>{t("dbMpNear").replace("{t}", tr[1]).replace("{d}", (p[12] ?? 0).toLocaleString("en"))}</span>}
      {canOpenMeters && p[7] === "approved" && <Link to={`/meters?open=${p[0]}`} className="mt-1 inline-block font-semibold text-navy underline">{t("dbMpOpen")}</Link>}
    </>;
  })();

  return (
    <div className="relative h-[460px] overflow-hidden rounded-tile border border-line bg-paper-2 max-sm:h-[360px]">
      <div ref={box} className="h-full w-full" />
      <div className="absolute end-2.5 top-2.5 flex flex-col gap-1.5">
        {(["streets", "sat"] as const).map((b) => (
          <button key={b} type="button" onClick={() => setBaseMap(b)} aria-pressed={base === b}
            className={`rounded-[10px] px-3 py-1.5 text-[12px] font-semibold shadow-float ${base === b ? "bg-navy text-white" : "bg-paper text-ink"}`}>
            {t(b === "sat" ? "mpSat" : "mpStreets")}
          </button>
        ))}
      </div>
      {card && (
        <div className="absolute bottom-10 start-2.5 z-10 max-w-[300px] rounded-xl bg-paper/95 px-3 py-2 pe-8 text-[12px] leading-relaxed shadow-float">
          <button type="button" onClick={() => setPicked(null)} aria-label={t("ifClose")} className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-3 w-3" /></button>
          {card}
        </div>
      )}
    </div>
  );
}
