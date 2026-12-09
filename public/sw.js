// Meter Ops service worker (phase 11): keeps the app's own files so it opens fast and without internet.
// Data (tasks, records) is never cached here: the app keeps its last task list itself.
const CACHE = "meter-ops-v1";
// Map pieces (phase 8): street tiles, their fonts and icons, and satellite photos. Their addresses never
// change content (OpenFreeMap puts a version in the path), so a kept copy is used first. Capped in size.
const TILES = "meter-ops-tiles-v1";
const TILE_LIMIT = 6000;
const isTile = (u) =>
  (u.hostname === "tiles.openfreemap.org" && /^\/(planet\/\d{8}_|fonts\/|sprites\/|natural_earth\/)/.test(u.pathname)) ||
  (u.hostname === "server.arcgisonline.com" && u.pathname.includes("/World_Imagery/MapServer/tile/"));
let puts = 0;
async function trimTiles() {
  const c = await caches.open(TILES), keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - TILE_LIMIT))) await c.delete(k);
}
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/brand/logo-mark-light.svg", "/fonts/rudaw/rudawregular2.ttf"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== TILES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (isTile(url)) {
    e.respondWith(caches.open(TILES).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { c.put(req, res.clone()); if (++puts % 300 === 0) trimTiles(); }
      return res;
    }))));
    return;
  }
  if (url.origin !== self.location.origin) return; // Supabase and Google Fonts go straight to the network
  // Pages: network first, the saved page when offline (every address is the same app).
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => { caches.open(CACHE).then((c) => c.put("/", res.clone())); return res; }).catch(() => caches.match("/")));
    return;
  }
  // Built files (their names change with each version), icons, fonts: from the cache, else the network.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/brand/"))) {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  })));
});
