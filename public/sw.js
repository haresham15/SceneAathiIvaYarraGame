// Replaced at build time with a hash of the bundle (see vite.config.ts), so each
// deploy gets a fresh cache and activate() evicts the previous one.
const VERSION = 'scene-dev';
const FONTS = 'scene-fonts-v1';
const PRECACHE = [
  '/', '/index.html', '/manifest.webmanifest', '/assets/manifest.json',
  '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png',
  '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 200 only: cache.put rejects 206 partial responses (e.g. <audio> range requests).
const cacheable = (r, allowOpaque) =>
  r && (r.status === 200 || (allowOpaque && r.type === 'opaque'));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    );
    return;
  }

  // Unhashed same-origin files (Tier-B override manifest + drop-in PNG/MP3s) can change
  // between deploys: network-first, cache only as an offline fallback.
  const isHashedBundle = /-[A-Za-z0-9_-]{8}\.(js|css)$/.test(url.pathname);
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/') && !isHashedBundle) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req)),
    );
    return;
  }

  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (cacheable(res)) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })),
    );
    return;
  }

  // Character GLBs + Draco decoder: serve from cache instantly (works offline),
  // refresh in the background so a redeployed model shows up next visit.
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/models/') || url.pathname.startsWith('/draco/'))
  ) {
    e.respondWith(
      caches.open(VERSION).then((c) => c.match(req).then((hit) => {
        const net = fetch(req).then((res) => {
          if (cacheable(res)) c.put(req, res.clone()).catch(() => {});
          return res;
        });
        if (hit) {
          e.waitUntil(net.catch(() => {}));
          return hit;
        }
        return net;
      })),
    );
    return;
  }

  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    const opaqueOk = true; // <link rel=stylesheet> without crossorigin is no-cors → opaque
    e.respondWith(
      caches.open(FONTS).then((c) => c.match(req).then((hit) => {
        const net = fetch(req).then((res) => {
          if (cacheable(res, opaqueOk)) c.put(req, res.clone()).catch(() => {});
          return res;
        }).catch(() => hit);
        return hit || net;
      })),
    );
  }
});
