# BancoAlimentos Morelos PWA

PWA en JavaScript Vanilla para registrar las donaciones que los recolectores levantan en las sucursales, también sin conexión.

## Estrategias de caché, TTL y FIFO (Integrante 1)

*Jiménez Ureña Ángel Sebastián - Integrante 1 – Arquitectura base, Cache API e instalabilidad*

El Service Worker (`sw.js`) carga `db-helper.js`, `sw-cache.js` y `sw-sync.js` con `importScripts`, en ese orden. Las estrategias viven en `sw-cache.js`.

| Caché | Qué guarda | Estrategia |
|---|---|---|
| `static-bancoalimentos-v1` | App Shell: `index.html`, `styles.css`, `manifest.json`, íconos y todos los `.js` | Cache First |
| `catalogos-v1` | `data/cadenas.json`, `data/categorias.json`, `data/recolectores.json` | Cache First con TTL de 24 h |
| `historial-v1` | `GET https://jsonplaceholder.typicode.com/posts/{n}` | Network First, máximo 30 entradas (FIFO) |

Las peticiones que no son `GET` (el `POST` de sincronización) no pasan por la caché.

### Ciclo de vida
- **install:** `cache.addAll()` guarda el App Shell. Es todo o nada: si un archivo falla, no se guarda ninguno y el Service Worker no se instala, para no dejar una app a medias sin conexión.
- **activate:** borra las cachés de esta app cuyo nombre no está en la lista vigente (por ejemplo `static-bancoalimentos-v1` cuando se sube a `-v2`). Solo toca cachés de esta app, porque en GitHub Pages el origen se comparte con otros repositorios.
- **Versionado:** para publicar un App Shell nuevo se cambia el sufijo de versión en `CACHE_ESTATICO`.

### TTL con `x-sw-timestamp`
1. Al guardar un catálogo se crea una copia de la respuesta con la cabecera `x-sw-timestamp = Date.now()`.
2. Al leerlo, si `Date.now() - x-sw-timestamp` es menor que 24 h, se responde desde la caché.
3. Si ya venció, se vuelve a pedir a la red y se guarda con un timestamp nuevo.
4. Si venció y no hay red, se responde con la copia vencida antes que fallar.

### FIFO del historial
Cada respuesta correcta de la API se guarda en `historial-v1`. Después, `cache.keys()` devuelve las entradas en orden de llegada y se borran las más antiguas hasta dejar 30. Sin red, se responde con la copia guardada.

### Navegación sin conexión
Si se abre una página que no está en caché y no hay red, se responde con `index.html`.

### Instalabilidad (`install.js`)
- Registra `./sw.js`.
- Android y escritorio: captura `beforeinstallprompt`, lo pospone con `preventDefault()` y muestra el botón **Instalar app** en `#banner-instalacion`.
- iOS: no existe `beforeinstallprompt`, así que muestra las instrucciones manuales (**Compartir → Agregar a inicio**). El ícono de inicio sale de `<link rel="apple-touch-icon">`.

## Object stores y estados del manifiesto (Integrante 2)

*Cesar Emilio - Integrante 2 – Motor de persistencia: IndexedDB y patrón Outbox multi-store*

La persistencia vive en `db-helper.js`, que se carga en la página y en el Service Worker (`importScripts`), por eso no usa `window` ni `document`. El flujo de la recolección está en `app.js`.

### Base de datos
Base `bancoalimentos-db`, versión 1. Los stores se crean en `onupgradeneeded`, que solo corre cuando la base no existe o cuando sube la versión.

| Store | keyPath | Contenido |
|---|---|---|
| `cadenas_tiendas` | `idSucursal` | Catálogo de sucursales (copia para trabajar sin red) |
| `categorias_alimento` | `idCategoria` | Catálogo de categorías |
| `outbox_donaciones` | `folioDonacion` | Manifiestos: borradores, pendientes y sincronizados (patrón Outbox) |
| `bitacora_acopio` | `id` (autoIncrement) | `{ fecha, evento, folioDonacion, detalle }` |

### Estados del manifiesto (`estatusSync`)

| Estado | Significa | Se puede |
|---|---|---|
| `en_carga` | Borrador: el recolector sigue en la sucursal | Editar y eliminar |
| `pendiente` | Cerrado y firmado, esperando red para enviarse | Solo cambiar a `sincronizado` |
| `sincronizado` | Ya llegó a la API | Nada (RN-07, inmutable) |

`en_carga` → (Cerrar y Firmar) → `pendiente` → (sync o respaldo online) → `sincronizado`

### Transacciones
- **Lecturas** (`readonly`): se resuelven con `req.onsuccess`, que ya trae el resultado. Varias lecturas pueden correr a la vez.
- **Escrituras** (`readwrite`): se resuelven con `tx.oncomplete`, cuando todo quedó guardado. Si una operación falla, la transacción se aborta y no se guarda nada.
- **Un manifiesto, una transacción:** el manifiesto se guarda completo, con todos sus lotes, en un solo `put`. Nunca queda un manifiesto a medias.
- **Catálogos:** todos los `put` de un catálogo van en una sola transacción.
- **Inmutabilidad (RN-07):** `guardarManifiesto` y `actualizarEstatusManifiesto` leen el registro y lo escriben dentro de la misma transacción `readwrite`. Si ya está `sincronizado`, se llama `tx.abort()` y la Promesa se rechaza. `eliminarManifiesto` solo borra borradores (`en_carga`).

### Funciones (todas devuelven Promesa)
`abrirDB()`, `guardarManifiesto(manifiesto)`, `obtenerManifiesto(folio)`, `obtenerTodosLosManifiestos()`, `actualizarEstatusManifiesto(folio, nuevoEstatus)`, `eliminarManifiesto(folio)`, `guardarCatalogo(store, items)`, `obtenerCatalogo(store)`, `registrarBitacora(evento, folio, detalle)`.

### Flujo en `app.js`
1. Carga los catálogos de la red (o de la caché del SW) y los guarda en IndexedDB; sin red usa la copia de IndexedDB.
2. Recolector y sucursal → borrador `en_carga`. Cada cambio (ubicación, lote, foto) vuelve a guardar el borrador; si se cierra la app, al abrirla se retoma.
3. Ubicación con pre-permiso; si falla el GPS, `coordenadasAnden = null` y se pide el folio de acceso (Plan B).
4. Al cerrar: `evaluarCierre()` → `pendiente` + `timestampCierre` → `guardarManifiesto` → bitácora → `solicitarSincronizacion()`.
5. El historial y el tablero se vuelven a pintar cuando llega el aviso `OUTBOX_SINCRONIZADO`.

## Sincronización y hardware (Integrante 3)

*Teja Carvajal Erick Humberto - Integrante 3 – Sincronización en Segundo Plano y Hardware*

### Background Sync (`sw-sync.js`, `sync-client.js`)
- Al cerrar y firmar un manifiesto queda en `outbox_donaciones` con `estatusSync: 'pendiente'` y la página llama a `solicitarSincronizacion()`.
- **Con `SyncManager`** (Chrome/Android): se registra la etiqueta `sync-donaciones`. El navegador, no el Service Worker, detecta cuándo vuelve la red y dispara el evento `sync`, incluso con la app cerrada.
- El SW lee los manifiestos `pendiente`, hace `POST` a `https://jsonplaceholder.typicode.com/posts` con `Promise.all`, marca cada uno como `sincronizado`, escribe en `bitacora_acopio` y avisa a las pestañas con `postMessage({ tipo: 'OUTBOX_SINCRONIZADO', timestamp })`.
- Si algo falla, el error se relanza dentro de `event.waitUntil()` para que el navegador reintente más tarde.
- **Sin `SyncManager`** (Safari/iOS, Firefox): respaldo desde la página con el evento `online` y al abrir la app si ya hay red. El respaldo no se activa cuando existe `SyncManager`, y la bandera `sincronizando` evita envíos duplicados.

### Geolocalización (`geo-helper.js`)
- `getCurrentPosition` con alta precisión, 15 s de espera y `maximumAge: 0`.
- Devuelve `{ lat, lng, precisionMetros }`. Si hay denegación, timeout o posición no disponible, rechaza con un `Error` y la app pasa al Plan B manual (RN-01).

### Cámara (`camera-helper.js`)
- Cámara trasera con `<video autoplay playsinline muted>` (requisito de iOS).
- La foto se dibuja en un `<canvas>` que no se agrega a la página, a un máximo de 800 px de ancho, y se exporta con `toDataURL('image/jpeg', 0.7)` (RN-06).
- `track.stop()` apaga la cámara en cuanto se captura o se cancela.

### Permisos éticos
- No se pide ningún permiso al cargar la app. Antes de usar el GPS o la cámara se muestra una tarjeta de pre-permiso que explica para qué se usa; el diálogo del navegador solo aparece si el usuario acepta.

## Reglas de negocio RN-01 a RN-07 (Integrante 4)

*Garcia Quiroz Gaspar Andres - Integrante 4 – Lógica de Negocio, Clasificador de Perecederos y Tablero de Acopio*

Las reglas viven en `reglas.js` como funciones puras y síncronas: reciben datos y devuelven un resultado, sin tocar la pantalla ni IndexedDB. `captura-lotes.js` dibuja el formulario y la lista de lotes, y `tablero.js` el tablero de acopio.

| Regla | Qué exige | Dónde |
|---|---|---|
| RN-01 | Andén validado con GPS: precisión de 50 m o mejor y distancia máxima de 150 m (Haversine). Sin GPS confiable se pide el folio de acceso (`manual_anden`); a más de 150 m, una justificación (`fuera_rango`). | `clasificarUbicacion`, `distanciaMetros` |
| RN-02 | Semáforo de caducidad: 3 días o más = apto (verde), 0 a 2 días = consumo inmediato (naranja), vencido = merma o descarte (rojo). | `diasRestantes`, `evaluarCaducidad` |
| RN-03 | Peso neto aprovechable = peso bruto − merma. La merma no puede ser negativa ni mayor al bruto. | `calcularPesoNeto`, `validarLote` |
| RN-04 | Los lotes de categorías con refrigeración exigen confirmar la cadena de frío. | `validarLote` |
| RN-05 | Foto de evidencia obligatoria si la merma pasa del 15 % del peso bruto o si se dona 0 kg. | `requiereEvidenciaFoto` |
| RN-06 | La foto se comprime antes de guardarse (800 px, JPEG 0.7). | `camera-helper.js` (Integrante 3) |
| RN-07 | Un manifiesto sincronizado no se modifica. La regla se consulta aquí y se hace cumplir al escribir en `db-helper.js`. | `puedeEditarse` |

### Cierre del manifiesto

`evaluarCierre(manifiesto)` devuelve la lista de errores que impiden cerrar: que el manifiesto no esté sincronizado, la justificación o el folio según la validación de ubicación, y la foto si la exige RN-05 (un manifiesto sin lotes cuenta como 0 kg y también la pide). Con la lista vacía, `app.js` lo pasa a `pendiente`.

### Tablero de acopio

`resumirPorCategoria(manifiestos, categorias)` suma el peso aprovechable por categoría. Ignora los borradores (`en_carga`) y los lotes de merma o descarte. `repartirEnDespensas(resumen, n)` reparte esos kilos entre `n` despensas y `renderizarTablero` los dibuja.
