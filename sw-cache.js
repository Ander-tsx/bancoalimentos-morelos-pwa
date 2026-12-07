// Jiménez Ureña Ángel Sebastián - Integrante 1 – Arquitectura base, Cache API e instalabilidad

// Se carga dentro del Service Worker con importScripts: aquí no existen window ni document.

// Versionado: si cambia el App Shell, se sube a -v2 y activate borra la -v1
const CACHE_ESTATICO = 'static-bancoalimentos-v1';
const CACHE_CATALOGOS = 'catalogos-v1';
const CACHE_HISTORIAL = 'historial-v1';
const CACHES_VIGENTES = [CACHE_ESTATICO, CACHE_CATALOGOS, CACHE_HISTORIAL];

const TTL_CATALOGOS_MS = 24 * 60 * 60 * 1000;
const CABECERA_TIMESTAMP = 'x-sw-timestamp';
const MAX_HISTORIAL = 30;
const ORIGEN_API_HISTORIAL = 'https://jsonplaceholder.typicode.com';

// App Shell: si UNO de estos archivos falla, addAll falla completo y el SW no se instala
const ARCHIVOS_APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './db-helper.js',
  './geo-helper.js',
  './camera-helper.js',
  './reglas.js',
  './tablero.js',
  './captura-lotes.js',
  './sync-client.js',
  './install.js',
  './app.js',
  './sw-cache.js',
  './sw-sync.js'
];

// ---------- install y activate ----------

function precacheAppShell() {
  return caches.open(CACHE_ESTATICO)
    .then((cache) => cache.addAll(ARCHIVOS_APP_SHELL));
}

// Solo borra cachés de esta app (en GitHub Pages el origen se comparte con otros repos)
function esCacheDeEstaApp(nombre) {
  return nombre.indexOf('static-bancoalimentos-') === 0 ||
    nombre.indexOf('catalogos-') === 0 ||
    nombre.indexOf('historial-') === 0;
}

function borrarCachesViejas() {
  return caches.keys().then((nombres) => {
    const viejas = nombres.filter((nombre) => {
      return esCacheDeEstaApp(nombre) && CACHES_VIGENTES.indexOf(nombre) === -1;
    });

    return Promise.all(viejas.map((nombre) => caches.delete(nombre)));
  });
}

// ---------- ¿Qué tipo de petición es? ----------

function esCatalogo(url) {
  return url.origin === self.location.origin &&
    url.pathname.indexOf('/data/') !== -1 &&
    url.pathname.slice(-5) === '.json';
}

// GET https://jsonplaceholder.typicode.com/posts/{n}
function esHistorial(url) {
  return url.origin === ORIGEN_API_HISTORIAL && /^\/posts\/\d+$/.test(url.pathname);
}

function esMismoOrigen(url) {
  return url.origin === self.location.origin;
}

function guardarEnCache(nombreCache, request, respuesta) {
  return caches.open(nombreCache)
    .then((cache) => cache.put(request, respuesta));
}

// ---------- App Shell: Cache First ----------

function cacheFirstEstatico(request) {
  return caches.match(request, { ignoreSearch: true }).then((guardada) => {
    return guardada || fetch(request);
  });
}

// Si una página no está en caché y no hay red, se muestra index.html
function respuestaNavegacion(request) {
  return cacheFirstEstatico(request).catch(() => caches.match('./index.html'));
}

// ---------- Catálogos: Cache First con TTL de 24 h ----------

// Copia la respuesta agregándole la hora en que se guardó
function marcarConTimestamp(respuesta) {
  return respuesta.blob().then((cuerpo) => {
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.set(CABECERA_TIMESTAMP, String(Date.now()));

    return new Response(cuerpo, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: cabeceras
    });
  });
}

function estaVigente(respuesta) {
  const guardadoEn = Number(respuesta.headers.get(CABECERA_TIMESTAMP));
  return Date.now() - guardadoEn < TTL_CATALOGOS_MS;
}

function pedirYGuardarCatalogo(request) {
  return fetch(request).then((respuesta) => {
    if (!respuesta.ok) {
      return respuesta;
    }

    return marcarConTimestamp(respuesta).then((marcada) => {
      return guardarEnCache(CACHE_CATALOGOS, request, marcada.clone())
        .then(() => marcada);
    });
  });
}

function cacheFirstConTTL(request) {
  return caches.match(request, { cacheName: CACHE_CATALOGOS }).then((guardada) => {
    if (guardada && estaVigente(guardada)) {
      return guardada;
    }

    // Vencida o inexistente: a la red. Sin red, mejor la vencida que nada.
    return pedirYGuardarCatalogo(request).catch((error) => {
      if (guardada) {
        return guardada;
      }
      throw error;
    });
  });
}

// ---------- Historial: Network First con FIFO de 30 ----------

// cache.keys() devuelve las entradas en orden de llegada: las primeras son las más viejas
function recortarHistorial() {
  return caches.open(CACHE_HISTORIAL).then((cache) => {
    return cache.keys().then((llaves) => {
      const sobrantes = llaves.slice(0, Math.max(0, llaves.length - MAX_HISTORIAL));
      return Promise.all(sobrantes.map((llave) => cache.delete(llave)));
    });
  });
}

function networkFirstHistorial(request) {
  return fetch(request)
    .then((respuesta) => {
      if (!respuesta.ok) {
        return respuesta;
      }

      return guardarEnCache(CACHE_HISTORIAL, request, respuesta.clone())
        .then(() => recortarHistorial())
        .then(() => respuesta);
    })
    .catch(() => {
      return caches.match(request, { cacheName: CACHE_HISTORIAL }).then((guardada) => {
        return guardada || Response.error();
      });
    });
}
