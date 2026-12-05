import type { Fix } from "@/data/work";

// The phone's location for Start / Stop work. Nothing is tracked in between.

export type LocState = "finding" | "ready" | "denied" | "none";

/** Follow the location while a task is open, so Start is instant. Returns a stop function. */
export function watchLocation(on: (state: LocState, fix: Fix | null) => void): () => void {
  if (!("geolocation" in navigator)) { on("none", null); return () => {}; }
  on("finding", null);
  const id = navigator.geolocation.watchPosition(
    (p) => on("ready", { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
    (e) => on(e.code === e.PERMISSION_DENIED ? "denied" : "none", null),
    { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

/** One fresh location, or null after the time limit (no location, refused, or no GPS). */
export function getFix(timeoutMs = 20_000): Promise<Fix | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs + 500);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(timer); resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); },
      () => { clearTimeout(timer); resolve(null); },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: timeoutMs },
    );
  });
}

/** A link that opens the place on a map (Google Maps works on Android and iPhone). */
export const mapLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
