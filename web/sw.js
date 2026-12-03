// Service worker: menyimpan "kerangka" aplikasi agar cepat dibuka & bisa dipasang.
// Video dan data TIDAK disimpan di HP (tetap privat di server).
const CACHE = 'deutschtok-v4';
const KERANGKA = ['./', 'index.html', 'style.css', 'app.js', 'musik.js', 'lagu.js', 'editor.js', 'config.js', 'supabase.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(KERANGKA))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('kamus.txt')) return;
  // jaringan dulu (supaya selalu versi terbaru), cache jika offline
  e.respondWith(
    fetch(e.request).then((r) => { const k = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
