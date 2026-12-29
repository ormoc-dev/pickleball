const CACHE = "pickle-court-v65";

function basePath() {
  const path = self.location.pathname.replace(/\/sw\.js$/, "");
  return path.endsWith("/") ? path.slice(0, -1) : path;
}

function sameOrigin(url) {
  try {
    return new URL(url).origin === self.location.origin;
  } catch {
    return false;
  }
}

function isAppShell(request, url) {
  if (request.mode === "navigate") return true;
  if (request.destination === "document") return true;
  const p = url.pathname;
  return (
    p.endsWith(".html") ||
    p.endsWith(".js") ||
    p.endsWith(".css") ||
    p.endsWith(".webmanifest")
  );
}

self.addEventListener("install", (event) => {
  const base = basePath();
  const assets = [
    `${base}/`,
    `${base}/index.html`,
    `${base}/src/styles/main.css?v=23`,
    `${base}/src/styles/club.css?v=14`,
    `${base}/src/main.js?v=26`,
    `${base}/src/game.js?v=11`,
    `${base}/src/athlete.js?v=2`,
    `${base}/src/gear.js?v=2`,
    `${base}/src/movement.js`,
    `${base}/src/crowd.js`,
    `${base}/src/trees.js`,
    `${base}/src/traffic.js`,
    `${base}/src/studio.js`,
    `${base}/src/court-env.js`,
    `${base}/src/mesh-merge.js`,
    `${base}/src/controls.js?v=3`,
    `${base}/src/profile.js`,
    `${base}/src/netplay.js`,
    `${base}/src/matchmaking.js`,
    `${base}/src/pwa.js?v=2`,
    `${base}/src/audio.js?v=10`,
    `${base}/src/touch-layout.js?v=3`,
    `${base}/src/viewport.js`,
    `${base}/vendor/three.module.js`,
    `${base}/vendor/three.core.js`,
    `${base}/manifest.webmanifest?v=2`,
    `${base}/public/icons/icon-192.png?v=2`,
    `${base}/public/icons/icon-512.png?v=2`,
    `${base}/public/icons/icon-maskable-512.png?v=2`,
    `${base}/public/icons/apple-touch-icon.png?v=2`,
    `${base}/public/icons/favicon.png?v=2`,
    `${base}/public/bgmusic/xtremefreddy-game-music-loop-6-144641.mp3`,
  ];

  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(
          assets.map((url) =>
            cache.add(url).catch(() => {
              /* optional during first install */
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (!sameOrigin(request.url)) return;

  const url = new URL(request.url);
  if (url.pathname.endsWith("/sw.js") || url.pathname.endsWith("sw.js")) {
    event.respondWith(fetch(request));
    return;
  }

  if (isAppShell(request, url)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match(`${basePath()}/index.html`)))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetched = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});
