import { useEffect, useRef } from "react";
import maplibregl, { type Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { STREETS_STYLE } from "@/pages/map/mapStyle";

// A small street map for the review: the customer (blue), where the meter was installed (gold) and the transformer (navy),
// with a dashed line from the customer to the install point. Loaded only when a record is opened (lazy).
try { if (maplibregl.getRTLTextPluginStatus() === "unavailable") void maplibregl.setRTLTextPlugin("/maplibre/mapbox-gl-rtl-text.js", true); } catch { /* already set */ }

type P = { lat: number; lng: number };
export type MiniMapProps = { install: P; customer: P | null; transformer: P | null; label?: string | null; height?: number };

const dot = (color: string, size: number, square = false) => {
  const el = document.createElement("div");
  el.style.cssText = `width:${size}px;height:${size}px;background:${color};border:2.5px solid #fff;border-radius:${square ? "4px" : "50%"};box-shadow:0 1px 4px rgba(5,30,57,.45)`;
  return el;
};

export default function MiniMap({ install, customer, transformer, label, height = 170 }: MiniMapProps) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!box.current) return;
    const pts: P[] = [install, ...(customer ? [customer] : []), ...(transformer ? [transformer] : [])];
    const map: MLMap = new maplibregl.Map({
      container: box.current, style: STREETS_STYLE, center: [install.lng, install.lat], zoom: 17, attributionControl: { compact: true },
      interactive: true, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    });
    map.scrollZoom.disable();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    if (pts.length > 1) {
      const b = new maplibregl.LngLatBounds();
      pts.forEach((p) => b.extend([p.lng, p.lat]));
      map.fitBounds(b, { padding: 34, maxZoom: 18, duration: 0 });
    }
    const markers: maplibregl.Marker[] = [];
    if (transformer) markers.push(new maplibregl.Marker({ element: dot("#051e39", 14, true) }).setLngLat([transformer.lng, transformer.lat]).addTo(map));
    if (customer) markers.push(new maplibregl.Marker({ element: dot("#2f6db3", 15) }).setLngLat([customer.lng, customer.lat]).addTo(map));
    markers.push(new maplibregl.Marker({ element: dot("#d49836", 19) }).setLngLat([install.lng, install.lat]).addTo(map));
    map.on("load", () => {
      if (!customer) return;
      map.addSource("gap", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[customer.lng, customer.lat], [install.lng, install.lat]] } } });
      map.addLayer({ id: "gap", type: "line", source: "gap", paint: { "line-color": "#8a5f13", "line-width": 2, "line-dasharray": [2, 1.5] } });
    });
    return () => { markers.forEach((m) => m.remove()); map.remove(); };
  }, [install, customer, transformer]);

  return (
    <div className="relative overflow-hidden rounded-[13px] border border-line" style={{ height }} dir="ltr">
      <div ref={box} style={{ position: "absolute", inset: 0 }} />
      {label && <span className="pointer-events-none absolute start-2 top-2 rounded-full border border-[#ecd3a5] bg-white/95 px-2 py-0.5 text-[11.5px] font-bold text-[#8a5f13]">{label}</span>}
    </div>
  );
}
