// Service worker : l'app s'ouvre tout de suite depuis le téléphone, même sans réseau, puis se met à jour en fond.
// - La page, les icônes et les polices : servies depuis le cache, rafraîchies en arrière-plan.
// - Les listes TCGdex (extensions, cartes Wizards) : idem, elles changent rarement et l'API ne les met jamais en cache.
// - Le serveur des cartes (Apps Script) : jamais mis en cache, l'app garde déjà la dernière liste de son côté.
// - Les images de cartes : rien à faire, le navigateur les garde déjà un an.
const CACHE = 'whatstock-v1';
const SHELL = ['./', 'index.html', 'icon-180.png', 'icon-96.png', 'ed1.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Réponse du cache tout de suite ; la version du réseau remplace celle du cache pour la prochaine fois.
async function staleWhileRevalidate(e, key) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key, { ignoreSearch: true });
  const net = fetch(e.request).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net;
}
// Réseau d'abord (vérification de mise à jour de l'app) ; le cache seulement si le réseau ne répond pas.
async function networkFirst(e, key) {
  const cache = await caches.open(CACHE);
  try { const r = await fetch(e.request); if (r.ok) cache.put(key, r.clone()); return r; }
  catch (err) { const hit = await cache.match(key, { ignoreSearch: true }); if (hit) return hit; throw err; }
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const scope = new URL(self.registration.scope);
  if (url.origin === scope.origin && url.pathname.startsWith(scope.pathname)) {
    // Toutes les adresses de la page (avec #k=…, ?r=…) partagent la même entrée.
    const isPage = req.mode === 'navigate' || url.pathname === scope.pathname || url.pathname.endsWith('/index.html');
    const key = isPage ? scope.pathname : url.pathname;
    // checkUpdate() demande la page avec cache « no-cache » : il veut la version du serveur.
    return e.respondWith(isPage && (req.cache === 'no-cache' || req.cache === 'reload') ? networkFirst(e, key) : staleWhileRevalidate(e, key));
  }
  if (url.hostname === 'api.tcgdex.net' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    return e.respondWith(staleWhileRevalidate(e, req.url));
  }
});
