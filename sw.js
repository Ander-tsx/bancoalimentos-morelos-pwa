// Jiménez Ureña Ángel Sebastián - Integrante 1 – Arquitectura base, Cache API e instalabilidad

// Orden fijo del plan: IndexedDB, luego caché, luego sync (sw-sync.js usa db-helper.js)
importScripts('./db-helper.js', './sw-cache.js', './sw-sync.js');

// install: guarda el App Shell. Si addAll falla, este SW no se instala.
self.addEventListener('install', (event) => {
  event.waitUntil(
    precacheAppShell().then(() => self.skipWaiting())
  );
});

// activate: borra las versiones viejas de la caché y toma control de las pestañas abiertas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    borrarCachesViejas().then(() => self.clients.claim())
  );
});

// fetch: elige la estrategia según la URL. Los POST (sincronización) pasan directo a la red.
self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  if (esHistorial(url)) {
    event.respondWith(networkFirstHistorial(request));
    return;
  }

  if (esCatalogo(url)) {
    event.respondWith(cacheFirstConTTL(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(respuestaNavegacion(request));
    return;
  }

  if (esMismoOrigen(url)) {
    event.respondWith(cacheFirstEstatico(request));
  }
});
