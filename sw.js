/* 單字發音 PWA service worker
   - 頁面（shell）：先試網路（4 秒逾時），失敗就用快取 → 有網路時自動拿到新版，沒網路也能開
   - 音檔（.mp3）：只從 'audio' 快取讀，沒有才上網抓；首頁負責一次全部下載 */
const SHELL = 'wls-shell-1e4b4668';
const AUDIO = 'wls-audio';
const SHELL_FILES = ["index.html", "manifest.webmanifest", "files.json", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "g1/index.html", "g4/index.html", "g5/index.html"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL)
    .then(c => c.addAll(SHELL_FILES.map(p => new Request(p, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('wls-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function keyOf(url) {
  const u = new URL(url);
  let k = u.origin + u.pathname;
  if (k.endsWith('/')) k += 'index.html';
  return k;
}

function withTimeout(p, ms) {
  return new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (u.searchParams.has('dl')) return;            // 首頁下載用：直接走網路
  const key = keyOf(r.url);

  if (u.pathname.endsWith('.mp3')) {
    e.respondWith(caches.open(AUDIO).then(c => c.match(key)).then(m => m || fetch(r)));
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(SHELL);
    try {
      const net = await withTimeout(fetch(r, { cache: 'no-cache' }), 4000);
      if (net.ok) c.put(key, net.clone());
      return net;
    } catch (err) {
      const m = await c.match(key);
      if (m) return m;
      throw err;
    }
  })());
});
