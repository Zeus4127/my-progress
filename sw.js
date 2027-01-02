/* Scoped service worker for My Progress (offline reload after one visit).
 * Deletes ONLY caches with the "mp-" prefix so neighbouring GitHub Pages apps stay untouched.
 * Precaches core data plus the compact Home & Projects thumbnails (~1.2 MB total; skips unviewed
 * wide banners and falls back to the cached compact preview offline).
 */
const CACHE = "mp-v14-20270102f";
const CORE = [
  "./",
  "./index.html",
  "./data.js",
  "./fonts/saira.woff2",
  "./fonts/public-sans.woff2",
  "./fonts/jetbrains-mono.woff2",
  "./business.js?v=20270102f",
  "./business.css?v=20270102f",
  "./feed/my_business.json",
  "./feed/list.json",
  "./feed/queue.json",
  "./feed/ideas.json",
  "./feed/sectors_health.json",
  "./feed/system_health_v2.json",
  "./feed/projects/acreage.json",
  "./feed/projects/appfinder.json",
  "./feed/projects/bargain.json",
  "./feed/projects/granite-storms.json",
  "./feed/projects/granite-thunder.json",
  "./feed/projects/hill.json",
  "./feed/projects/client-job.json",
  "./feed/projects/my-progress.json",
  "./feed/projects/parked.json",
  "./feed/projects/pitchsites.json",
  "./feed/projects/print.json",
  "./feed/projects/pulse-routine.json",
  "./feed/projects/shares.json",
  "./feed/projects/social-manager.json",
  "./feed/projects/studio.json",
  "./feed/projects/survival.json",
  "./feed/projects/system-checks.json",
  "./feed/projects/system.json",
  "./feed/projects/track.json",
  "./feed/projects/travel.json",
  "./feed/projects/world-recipe-book.json",
  "./img/acreage.jpg",
  "./img/app-finder.jpg",
  "./img/bargain-finder.jpg",
  "./img/granite-belt-3d.jpg",
  "./img/hillview-refuge.jpg",
  "./img/hull-studio.jpg",
  "./img/racing-app.jpg",
  "./img/share-crypto-trades.jpg",
  "./img/survive-offline.jpg",
  "./img/travel-hull.jpg",
  "./img/world-recipe-book.jpg",
  "./img/live/acreage-c.webp",
  "./img/live/appfinder-c.webp",
  "./img/live/bargain-c.webp",
  "./img/live/hill-c.webp",
  "./img/live/print-c.webp",
  "./img/live/shares-c.webp",
  "./img/live/studio-c.webp",
  "./img/live/survival-c.webp",
  "./img/live/track-c.webp",
  "./img/live/travel-c.webp",
  "./img/live/world-recipe-book-c.webp",
  "./img/live/track-l.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(CORE.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mp-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Strip ?t=... cache-busters on JSON feed files so offline reads always hit the saved cache key.
  const isFeedJson = url.pathname.includes("/feed/") && url.pathname.endsWith(".json");
  const cacheKey = isFeedJson ? new Request(url.origin + url.pathname) : req;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("./index.html", copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match("./index.html").then((hit) => hit || caches.match("./")))
    );
    return;
  }

  // Page code and data always check for a newer copy first, so an old file can never be saved over a new one.
  const fresh = /\.(?:js|css|json)$/i.test(url.pathname);
  event.respondWith(
    (fresh ? fetch(req, { cache: "no-cache" }) : fetch(req))
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(cacheKey, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(cacheKey).then((hit) => {
          if (hit) return hit;
          return caches.match(req).then((hit2) => {
            if (hit2) return hit2;
            // Offline fallback for unvisited wide banners: use the precached compact preview.
            if (/\/img\/live\/[\w-]+-l\.webp$/i.test(url.pathname)) {
              const compactUrl = url.origin + url.pathname.replace(/-l\.webp$/i, "-c.webp");
              return caches.match(compactUrl);
            }
            return hit2;
          });
        })
      )
  );
});
