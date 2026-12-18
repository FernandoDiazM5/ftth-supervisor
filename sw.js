// Service worker: la app abre sin señal. Los datos van y vienen de Sheets por la red.
const CACHE = 'ftth-b97a237b73';
const BASICOS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICOS)).then(() => self.skipWaiting())); });
const TESELAS = 'ftth-teselas';   // mapa de las zonas recorridas (para usarlo sin señal); no se borra al actualizar
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TESELAS).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;                                   // la API (POST) siempre por la red
  const u = new URL(r.url);
  if (u.hostname === 'tile.openstreetmap.org') {                    // mapa: red primero; sin señal, lo guardado
    e.respondWith(caches.open(TESELAS).then(c => fetch(r).then(res => {
      if (res.ok) {
        c.put(r.url, res.clone());
        if (Math.random() < 0.02) c.keys().then(ks => { if (ks.length > 4000) ks.slice(0, ks.length - 4000).forEach(k => c.delete(k)); });
      }
      return res;
    }).catch(() => c.match(r.url).then(m => m || Response.error()))));
    return;
  }
  if (u.pathname.indexOf('/apk/') !== -1) return;                     // APK y su versión: siempre de la red
  if (/script\.google(usercontent)?\.com|accounts\.google\.com|openstreetmap|nominatim/.test(u.hostname)) return;   // datos y direcciones: red
  if (r.mode === 'navigate') {                                       // la app: red primero (versión nueva), si no hay señal la guardada
    // Con señal débil la red puede tardar minutos sin fallar: si no llega en 4 s se abre la guardada
    // (la descarga sigue y la versión nueva queda lista para la próxima vez que se abra)
    const red = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {   // no-cache: siempre pregunta si hay versión nueva
      if (res.ok) { const c = res.clone(); caches.open(CACHE).then(k => k.put('./index.html', c)); }
      return res;
    });
    e.waitUntil(red.catch(() => {}));
    e.respondWith(caches.match('./index.html').then(guardada => !guardada ? red.catch(() => Response.error()) : Promise.race([
      red.then(res => res.ok ? res : guardada).catch(() => guardada),
      new Promise(ok => setTimeout(() => ok(guardada), 4000))
    ])));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {   // íconos, librerías: guardados
    if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(CACHE).then(k => k.put(r, c)); }
    return res;
  })));
});
