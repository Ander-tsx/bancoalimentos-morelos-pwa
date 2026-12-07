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

_Pendiente._

## Sincronización y hardware (Integrante 3)

_Pendiente._

## Reglas de negocio RN-01 a RN-07 (Integrante 4)

_Pendiente._
