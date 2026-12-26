/* Prime Plan — service worker: abre offline e guarda o que a pessoa já viu */
importScripts('./avisos-sw.js'); // notificações
const V = 'primeplan-v13';
const SHELL = ['./', './index.html', './data.js', './avisos.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  '../js/config.js', '../js/cpj-backend.js?v=13', '../js/trilha.js?v=1', '../js/cursos.js', '../js/i18n.js?v=2', '../js/i18n-dict.js?v=2', '../img/aeroporto.jpg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin !== location.origin) {
    // fontes do Google: guarda depois da primeira vez; o resto (Supabase etc.) vai direto para a rede
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(caches.open(V).then(c => c.match(r).then(m => m || fetch(r).then(res => { c.put(r, res.clone()); return res }))));
    return;
  }
  // imagens e PDFs: cache primeiro; páginas e scripts: rede primeiro, cache se estiver offline
  // scripts: confere com o servidor a cada abertura (o cache do navegador guarda por 4 h e misturava versões)
  const cacheFirst = /\.(jpg|jpeg|png|webp|svg|pdf)$/i.test(u.pathname);
  e.respondWith(caches.open(V).then(async c => {
    if (cacheFirst) { const m = await c.match(r); if (m) return m; }
    try { const res = await fetch(r, /\.js$/i.test(u.pathname) ? { cache: 'no-cache' } : undefined); if (res.ok) c.put(r, res.clone()); return res; }
    catch (err) { return (await c.match(r)) || (await c.match(r, { ignoreSearch: true })) || (await c.match('./index.html')) || Response.error(); }
  }));
});
