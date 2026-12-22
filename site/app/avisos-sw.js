/* Prime Plan — notificações (carregado pelo sw.js com importScripts).
   O conteúdo vem da função "push": {web_push:8030, notification:{title, body, navigate, tag}}. */
self.addEventListener('push', e => {
  let n = {};
  try { n = (e.data && e.data.json().notification) || {} } catch (_) {}
  // sempre mostra algo: o Safari cancela a permissão de quem recebe push sem mostrar notificação
  e.waitUntil(self.registration.showNotification(n.title || 'Prime Plan', {
    body: n.body || '', tag: n.tag, icon: new URL('icons/icon-192.png', self.registration.scope).href,
    badge: new URL('icons/badge-96.png', self.registration.scope).href, data: { url: n.navigate }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const scope = self.registration.scope;
  let url = scope;
  try { const u = new URL(e.notification.data.url); url = scope + u.search + u.hash } catch (_) {} // sempre dentro do app
  e.waitUntil((async () => {
    const w = (await clients.matchAll({ type: 'window' })).find(c => c.url.startsWith(scope));
    if (w) { try { await w.focus(); if (await w.navigate(url)) return } catch (_) {} }
    return clients.openWindow(url);
  })());
});
