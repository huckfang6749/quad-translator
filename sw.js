const VOICE_CACHE = 'voice-v1'; // 使用者下載的語音，更新時保留
// 每次發布新版都要改版本號，檔案才會整批換新
const CACHE = 'translator-v10';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'basics.js', 'travel.js', 'voice.js', 'phrases.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// 同網址下還有其他 App，只清自己的舊快取（translator-、voice- 開頭）
const isOld = (k) => (k.startsWith('translator-') && k !== CACHE) || (k.startsWith('voice-') && k !== VOICE_CACHE);
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter(isOld).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 只從同一版的快取讀取（離線或網路慢也能開），避免新舊檔案混用。
// 翻譯與語音請求（跨網域）不經過這裡。
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(e.request.url.includes('/vendor/voice/') ? VOICE_CACHE : CACHE)
      .then((c) => c.match(e.request, { ignoreSearch: true }))
      .then((hit) => hit || fetch(e.request))
  );
});
