const CACHE = 'translator-v2';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'phrases.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 先用快取立即開啟（離線或網路慢也能開），背景再抓新版，下次開啟生效。
// 翻譯與語音請求（跨網域）不經過這裡。
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const update = fetch(e.request, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await (await caches.open(CACHE)).put(e.request, res.clone());
    return res;
  });
  e.waitUntil(update.catch(() => {}));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || update));
});
