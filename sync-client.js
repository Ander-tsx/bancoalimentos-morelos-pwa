// Teja Carvajal Erick Humberto - Integrante 3 – Sincronización en Segundo Plano y Hardware

const ETIQUETA_SYNC = 'sync-donaciones';
const URL_API_DONACIONES = 'https://jsonplaceholder.typicode.com/posts';

// Evita dos envíos al mismo tiempo (por ejemplo, 'online' y el botón de cerrar)
let sincronizando = false;
let alActualizarPantalla = null;

// Chrome/Android sí lo tienen; Safari y Firefox no
function tieneSyncManager() {
  return 'serviceWorker' in navigator && 'SyncManager' in window;
}

// Se llama al cerrar y firmar un manifiesto
function solicitarSincronizacion() {
  if (tieneSyncManager()) {
    return navigator.serviceWorker.ready
      .then((registro) => registro.sync.register(ETIQUETA_SYNC))
      .catch((error) => {
        // Si el registro falla (navegador lo bloquea), enviamos desde la página
        console.warn('No se pudo registrar el sync:', error);
        return navigator.onLine ? sincronizarPendientesFallback() : null;
      });
  }

  if (navigator.onLine) {
    return sincronizarPendientesFallback();
  }

  // Sin red y sin SyncManager: se enviará cuando llegue el evento 'online'
  return Promise.resolve();
}

// Mismo envío que hace el SW, pero desde la página
function enviarManifiestoDesdePagina(manifiesto) {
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
      return registrarBitacora('sincronizado', manifiesto.folioDonacion, 'Enviado por respaldo online');
    });
}

function sincronizarPendientesFallback() {
  if (sincronizando) {
    return Promise.resolve();
  }

  sincronizando = true;

  return obtenerTodosLosManifiestos()
    .then((manifiestos) => {
      const pendientes = manifiestos.filter((m) => m.estatusSync === 'pendiente');
      return Promise.all(pendientes.map(enviarManifiestoDesdePagina));
    })
    .then(() => {
      sincronizando = false;

      if (alActualizarPantalla) {
        alActualizarPantalla();
      }
    })
    .catch((error) => {
      // Se baja la bandera para que el siguiente intento sí corra
      sincronizando = false;
      throw error;
    });
}

// app.js la llama una vez al arrancar y le pasa la función que repinta la pantalla
function iniciarSincronizacionCliente(alActualizar) {
  alActualizarPantalla = alActualizar;

  // Aviso del SW cuando terminó el sync en segundo plano
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (evento) => {
      if (evento.data && evento.data.tipo === 'OUTBOX_SINCRONIZADO') {
        alActualizar();
      }
    });
  }

  // Si hay SyncManager, el SW ya se encarga y no hacemos nada (sin duplicados)
  if (tieneSyncManager()) {
    return;
  }

  window.addEventListener('online', () => {
    sincronizarPendientesFallback().catch((error) => {
      console.warn('Respaldo online falló:', error);
    });
  });

  // iOS: si la app se abre ya con red, 'online' nunca se dispara
  if (navigator.onLine) {
    sincronizarPendientesFallback().catch((error) => {
      console.warn('Respaldo al abrir falló:', error);
    });
  }
}
