// Teja Carvajal Erick Humberto - Integrante 3 – Sincronización en Segundo Plano y Hardware
// Se carga dentro del Service Worker con importScripts (después de db-helper.js)

const ETIQUETA_SYNC = 'sync-donaciones';
const URL_API_DONACIONES = 'https://jsonplaceholder.typicode.com/posts';

// El navegador dispara 'sync' cuando detecta red, aunque la app esté cerrada
self.addEventListener('sync', (event) => {
  if (event.tag === ETIQUETA_SYNC) {
    // waitUntil mantiene vivo al SW hasta que la Promesa termine
    event.waitUntil(sincronizarOutbox());
  }
});

// POST de un manifiesto; si la API responde bien, lo marca como sincronizado
function enviarManifiesto(manifiesto) {
  return fetch(URL_API_DONACIONES, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(manifiesto)
  })
    .then((respuesta) => {
      if (!respuesta.ok) {
        throw new Error('La API respondió ' + respuesta.status);
      }

      return actualizarEstatusManifiesto(manifiesto.folioDonacion, 'sincronizado');
    })
    .then(() => {
      return registrarBitacora('sincronizado', manifiesto.folioDonacion, 'Enviado por Background Sync');
    });
}

// Avisa a todas las pestañas abiertas para que repinten la lista
function avisarPestanas() {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((pestanas) => {
      pestanas.forEach((pestana) => {
        pestana.postMessage({ tipo: 'OUTBOX_SINCRONIZADO', timestamp: Date.now() });
      });
    });
}

function sincronizarOutbox() {
  return obtenerTodosLosManifiestos()
    .then((manifiestos) => {
      const pendientes = manifiestos.filter((m) => m.estatusSync === 'pendiente');
      return Promise.all(pendientes.map(enviarManifiesto));
    })
    .then(() => avisarPestanas())
    .catch((error) => {
      console.error('Sync falló, el navegador reintentará:', error);
      // Relanzar hace que waitUntil falle y el navegador programe un reintento
      throw error;
    });
}
