// Cesar Emilio - Integrante 2 – Motor de persistencia: IndexedDB y patrón Outbox multi-store

// Se carga en la página y también en el Service Worker (importScripts): aquí no se usa window ni document.

const NOMBRE_DB = 'bancoalimentos-db';
const VERSION_DB = 1;

const STORE_CADENAS = 'cadenas_tiendas';
const STORE_CATEGORIAS = 'categorias_alimento';
const STORE_OUTBOX = 'outbox_donaciones';
const STORE_BITACORA = 'bitacora_acopio';

const MENSAJE_RN07 = 'RN-07: el manifiesto ya fue sincronizado y no se puede modificar.';

// onupgradeneeded solo corre cuando la base no existe o sube VERSION_DB: es el único lugar donde se crean stores
function crearStores(db) {
  if (!db.objectStoreNames.contains(STORE_CADENAS)) {
    db.createObjectStore(STORE_CADENAS, { keyPath: 'idSucursal' });
  }

  if (!db.objectStoreNames.contains(STORE_CATEGORIAS)) {
    db.createObjectStore(STORE_CATEGORIAS, { keyPath: 'idCategoria' });
  }

  if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
    db.createObjectStore(STORE_OUTBOX, { keyPath: 'folioDonacion' });
  }

  if (!db.objectStoreNames.contains(STORE_BITACORA)) {
    db.createObjectStore(STORE_BITACORA, { keyPath: 'id', autoIncrement: true });
  }
}

function abrirDB() {
  return new Promise((resolve, reject) => {
    const peticion = indexedDB.open(NOMBRE_DB, VERSION_DB);

    peticion.onupgradeneeded = () => crearStores(peticion.result);
    peticion.onsuccess = () => resolve(peticion.result);
    peticion.onerror = () => reject(peticion.error);
  });
}

// ---------- Ayudantes de transacción ----------

// Escritura: se resuelve con tx.oncomplete, cuando TODO quedó guardado en disco
function escribirEnStore(nombreStore, escribir) {
  return abrirDB().then((db) => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(nombreStore, 'readwrite');
      escribir(tx.objectStore(nombreStore));

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      // Si una operación falla, la transacción se deshace completa y se dispara abort
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    });
  });
}

// Lectura: se resuelve con req.onsuccess, que ya trae el resultado
function leerDeStore(nombreStore, leer) {
  return abrirDB().then((db) => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(nombreStore, 'readonly');
      const peticion = leer(tx.objectStore(nombreStore));

      peticion.onsuccess = () => {
        db.close();
        resolve(peticion.result);
      };
      peticion.onerror = () => {
        db.close();
        reject(peticion.error);
      };
    });
  });
}

// Lee el manifiesto y lo cambia en la MISMA transacción readwrite (nadie puede colarse en medio).
// decidir(actual, store) hace el put/delete, o devuelve un texto de error para cancelar todo.
function cambiarEnOutbox(folio, decidir) {
  return abrirDB().then((db) => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      const store = tx.objectStore(STORE_OUTBOX);
      const lectura = store.get(folio);
      let motivo = '';

      lectura.onsuccess = () => {
        motivo = decidir(lectura.result, store) || '';

        if (motivo) {
          tx.abort();
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(new Error(motivo || 'No se pudo guardar en IndexedDB.'));
      };
    });
  });
}

function estaSincronizado(manifiesto) {
  return manifiesto.estatusSync === 'sincronizado';
}

// ---------- Outbox de manifiestos ----------

// Crea o actualiza el borrador. El manifiesto con todos sus lotes va en un solo put = una sola transacción.
function guardarManifiesto(manifiesto) {
  return cambiarEnOutbox(manifiesto.folioDonacion, (actual, store) => {
    if (actual && estaSincronizado(actual)) {
      return MENSAJE_RN07;
    }

    store.put(manifiesto);
  }).then(() => manifiesto);
}

function obtenerManifiesto(folio) {
  return leerDeStore(STORE_OUTBOX, (store) => store.get(folio));
}

function obtenerTodosLosManifiestos() {
  return leerDeStore(STORE_OUTBOX, (store) => store.getAll());
}

// RN-07: si ya está sincronizado, la Promesa se rechaza y no se toca nada
function actualizarEstatusManifiesto(folio, nuevoEstatus) {
  return cambiarEnOutbox(folio, (actual, store) => {
    if (!actual) {
      return 'No existe el manifiesto ' + folio + '.';
    }

    if (estaSincronizado(actual)) {
      return MENSAJE_RN07;
    }

    actual.estatusSync = nuevoEstatus;
    store.put(actual);
  });
}

// Solo se pueden borrar borradores (en_carga): lo pendiente o sincronizado ya está firmado
function eliminarManifiesto(folio) {
  return cambiarEnOutbox(folio, (actual, store) => {
    if (!actual) {
      return 'No existe el manifiesto ' + folio + '.';
    }

    if (actual.estatusSync !== 'en_carga') {
      return 'Solo se pueden eliminar borradores.';
    }

    store.delete(folio);
  });
}

// ---------- Catálogos y bitácora ----------

// Todos los put van en una sola transacción: o se guarda el catálogo completo o nada
function guardarCatalogo(nombreStore, items) {
  return escribirEnStore(nombreStore, (store) => {
    items.forEach((item) => store.put(item));
  });
}

function obtenerCatalogo(nombreStore) {
  return leerDeStore(nombreStore, (store) => store.getAll());
}

// El id lo pone IndexedDB solo (autoIncrement)
function registrarBitacora(evento, folio, detalle) {
  return escribirEnStore(STORE_BITACORA, (store) => {
    store.add({
      fecha: new Date().toISOString(),
      evento: evento,
      folioDonacion: folio,
      detalle: detalle
    });
  });
}
