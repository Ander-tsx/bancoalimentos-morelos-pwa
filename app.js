// Cesar Emilio - Integrante 2 – Motor de persistencia: IndexedDB y patrón Outbox multi-store

// Orquesta el flujo: catálogos → recolector y sucursal → ubicación → lotes → foto → cierre → historial.

let listaSucursales = [];
let listaCategorias = [];
let listaRecolectores = [];
let manifiestoActual = null;
let numeroDespensas = 10;

const TEXTO_ESTATUS = {
  en_carga: 'Borrador',
  pendiente: 'Pendiente de enviar',
  sincronizado: 'Sincronizado'
};

const TEXTO_UBICACION = {
  en_anden: 'Llegada validada en el andén.',
  fuera_rango: 'Estás a más de 150 m del andén: escribe una justificación.',
  manual_anden: 'Sin GPS confiable (Plan B): captura el folio de acceso de proveedores.'
};

// ---------- Ayudantes de pantalla ----------

function porId(id) {
  return document.getElementById(id);
}

function nuevoParrafo(texto, clase) {
  const parrafo = document.createElement('p');
  parrafo.textContent = texto;
  parrafo.className = clase || '';
  return parrafo;
}

function nuevoBoton(texto, alTocar) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.textContent = texto;
  boton.addEventListener('click', alTocar);
  return boton;
}

// Select con una opción por elemento: textoDe(elemento) arma lo que se ve
function nuevoSelect(textoEtiqueta, elementos, campoId, textoDe) {
  const etiqueta = document.createElement('label');
  etiqueta.textContent = textoEtiqueta;
  const select = document.createElement('select');

  elementos.forEach((elemento) => {
    const opcion = document.createElement('option');
    opcion.value = elemento[campoId];
    opcion.textContent = textoDe(elemento);
    select.appendChild(opcion);
  });

  etiqueta.appendChild(select);
  return { etiqueta: etiqueta, select: select };
}

function mostrarErrores(contenedor, errores) {
  contenedor.innerHTML = '';
  errores.forEach((texto) => contenedor.appendChild(nuevoParrafo(texto)));
}

function mostrarVistaRecoleccion(enRecoleccion) {
  porId('vista-inicio').hidden = enRecoleccion;
  porId('vista-recoleccion').hidden = !enRecoleccion;
}

function actualizarBadgeRed() {
  porId('badge-red').textContent = navigator.onLine ? 'En línea' : 'Sin conexión';
}

// ---------- 1. Catálogos ----------

function pedirJSON(ruta) {
  return fetch(ruta).then((respuesta) => {
    if (!respuesta.ok) {
      throw new Error('No se pudo cargar ' + ruta);
    }
    return respuesta.json();
  });
}

// Red (o caché del Service Worker). Si no hay ninguna, usa la copia guardada en IndexedDB.
function cargarCatalogo(ruta, nombreStore) {
  return pedirJSON(ruta)
    .then((items) => guardarCatalogo(nombreStore, items).then(() => items))
    .catch(() => obtenerCatalogo(nombreStore));
}

function cargarCatalogos() {
  return Promise.all([
    cargarCatalogo('./data/cadenas.json', STORE_CADENAS),
    cargarCatalogo('./data/categorias.json', STORE_CATEGORIAS),
    pedirJSON('./data/recolectores.json').catch(() => [])
  ]).then((resultados) => {
    listaSucursales = resultados[0].filter((sucursal) => sucursal.activa);
    listaCategorias = resultados[1];
    listaRecolectores = resultados[2];
  });
}

function sucursalActual() {
  return listaSucursales.find((sucursal) => sucursal.idSucursal === manifiestoActual.idSucursal);
}

// ---------- 2. Recolector, sucursal y borrador ----------

function crearBorrador(idRecolector, idSucursal) {
  return {
    folioDonacion: 'DON-' + Date.now(),
    idSucursal: idSucursal,
    idRecolector: idRecolector,
    timestampLlegada: new Date().toISOString(),
    timestampCierre: null,
    coordenadasAnden: null,
    validacionUbicacion: 'manual_anden', // hasta que el GPS demuestre lo contrario
    folioAccesoProveedor: null,
    lotes: [],
    observacionesRecoleccion: null,
    evidenciaFotoBase64: null,
    estatusSync: 'en_carga'
  };
}

// Cada cambio del borrador se guarda: si se cierra la app, no se pierde nada
function guardarBorrador() {
  return guardarManifiesto(manifiestoActual);
}

function pintarInicio() {
  const vista = porId('vista-inicio');
  const recolector = nuevoSelect('Recolector', listaRecolectores, 'idRecolector', (r) => r.nombreCompleto + ' (' + r.numeroUnidad + ')');
  const sucursal = nuevoSelect('Sucursal', listaSucursales, 'idSucursal', (s) => s.nombreCadena + ' - ' + s.sucursal);
  const errores = document.createElement('div');
  errores.className = 'errores';

  const boton = nuevoBoton('Iniciar recolección', () => {
    if (!recolector.select.value || !sucursal.select.value) {
      mostrarErrores(errores, ['Elige recolector y sucursal.']);
      return;
    }
    iniciarRecoleccion(recolector.select.value, sucursal.select.value);
  });
  boton.className = 'boton-principal';

  vista.append(recolector.etiqueta, sucursal.etiqueta, errores, boton);
}

function iniciarRecoleccion(idRecolector, idSucursal) {
  manifiestoActual = crearBorrador(idRecolector, idSucursal);

  guardarBorrador()
    .then(() => registrarBitacora('borrador_creado', manifiestoActual.folioDonacion, 'Llegada a ' + idSucursal))
    .then(() => {
      abrirRecoleccion();
      validarUbicacion();
      pintarHistorial();
    })
    .catch((error) => alert(error.message));
}

function abrirRecoleccion() {
  mostrarVistaRecoleccion(true);
  porId('errores-cierre').innerHTML = '';
  pintarUbicacion('');
  pintarLotes();
  pintarFoto('');
}

// ---------- 3. Ubicación ----------

// Primero el pre-permiso propio; el diálogo del navegador sale solo si el usuario acepta
function pedirPermisoUbicacion(zona) {
  return consultarEstadoPermisoGeo().then((estado) => {
    if (estado === 'granted') {
      return true;
    }
    if (estado === 'denied') {
      return false;
    }
    return mostrarPrePermisoUbicacion(zona);
  });
}

function validarUbicacion() {
  const zona = porId('zona-ubicacion');
  let aviso = '';
  zona.innerHTML = '';

  pedirPermisoUbicacion(zona)
    .then((acepto) => (acepto ? obtenerUbicacionActual() : null))
    .catch((error) => {
      aviso = error.message; // GPS falló: coordenadas = null
      return null;
    })
    .then((coordenadas) => {
      manifiestoActual.coordenadasAnden = coordenadas;
      manifiestoActual.validacionUbicacion = clasificarUbicacion(coordenadas, sucursalActual());
      return guardarBorrador();
    })
    .then(() => pintarUbicacion(aviso))
    .catch((error) => pintarUbicacion(error.message));
}

// Campo de texto que se guarda en manifiestoActual[campo] al salir de él
function campoDelManifiesto(textoEtiqueta, campo) {
  const etiqueta = document.createElement('label');
  etiqueta.textContent = textoEtiqueta;
  const entrada = document.createElement('input');
  entrada.type = 'text';
  entrada.value = manifiestoActual[campo] || '';

  entrada.addEventListener('change', () => {
    manifiestoActual[campo] = entrada.value.trim() || null;
    guardarBorrador();
  });

  etiqueta.appendChild(entrada);
  return etiqueta;
}

function pintarUbicacion(aviso) {
  const zona = porId('zona-ubicacion');
  const validacion = manifiestoActual.validacionUbicacion;
  const coordenadas = manifiestoActual.coordenadasAnden;
  zona.innerHTML = '';

  if (aviso) {
    zona.appendChild(nuevoParrafo(aviso, 'errores'));
  }

  zona.appendChild(nuevoParrafo(TEXTO_UBICACION[validacion]));

  if (coordenadas) {
    zona.appendChild(nuevoParrafo('Precisión del GPS: ' + coordenadas.precisionMetros + ' m'));
  }

  if (validacion === 'fuera_rango') {
    zona.appendChild(campoDelManifiesto('Justificación', 'observacionesRecoleccion'));
  }

  if (validacion === 'manual_anden') {
    zona.appendChild(campoDelManifiesto('Folio de acceso de proveedores', 'folioAccesoProveedor'));
  }

  zona.appendChild(nuevoBoton('Validar ubicación otra vez', validarUbicacion));
}

// ---------- 4. Lotes ----------

function pintarLotes() {
  const zona = porId('zona-lotes');
  const contenedorFormulario = document.createElement('div');
  const contenedorLista = document.createElement('div');
  zona.innerHTML = '';
  zona.append(contenedorFormulario, contenedorLista);

  renderizarFormularioLote(contenedorFormulario, listaCategorias, (lote) => {
    manifiestoActual.lotes.push(lote);
    guardarBorrador()
      .then(() => {
        renderizarListaLotes(contenedorLista, manifiestoActual.lotes);
        pintarFoto('');
      })
      .catch((error) => alert(error.message));
  });

  renderizarListaLotes(contenedorLista, manifiestoActual.lotes);
}

// ---------- 5. Foto de evidencia ----------

function pintarFoto(aviso) {
  const zona = porId('zona-foto');
  const foto = manifiestoActual.evidenciaFotoBase64;
  zona.innerHTML = '';

  if (aviso) {
    zona.appendChild(nuevoParrafo(aviso, 'errores'));
  }

  if (!requiereEvidenciaFoto(manifiestoActual.lotes) && !foto) {
    zona.appendChild(nuevoParrafo('No se requiere foto de evidencia.'));
    return;
  }

  zona.appendChild(nuevoParrafo('Foto obligatoria: merma mayor al 15 % o donación de 0 kg.'));

  if (foto) {
    const imagen = document.createElement('img');
    imagen.src = foto;
    imagen.alt = 'Foto de evidencia';
    imagen.style.maxWidth = '100%';
    zona.appendChild(imagen);
  }

  zona.appendChild(nuevoBoton(foto ? 'Tomar otra foto' : 'Tomar foto', tomarFoto));
}

function tomarFoto() {
  const zona = porId('zona-foto');
  zona.innerHTML = '';

  mostrarPrePermisoCamara(zona)
    .then((acepto) => (acepto ? capturarFotoComprimida(zona) : null))
    .then((foto) => {
      if (foto) {
        manifiestoActual.evidenciaFotoBase64 = foto;
        return guardarBorrador();
      }
    })
    .then(() => pintarFoto(''))
    .catch((error) => pintarFoto(error.message));
}

// ---------- 6. Cerrar y firmar ----------

// El manifiesto ya está seguro como 'pendiente' en IndexedDB: si el envío falla, se reintenta después
function enviarPendientes() {
  new Promise((resolve) => resolve(solicitarSincronizacion()))
    .then(() => pintarHistorial())
    .catch((error) => console.error('El envío se reintentará:', error));
}

function cerrarManifiesto() {
  const errores = evaluarCierre(manifiestoActual);
  const contenedorErrores = porId('errores-cierre');

  if (errores.length > 0) {
    mostrarErrores(contenedorErrores, errores);
    return;
  }

  manifiestoActual.estatusSync = 'pendiente';
  manifiestoActual.timestampCierre = new Date().toISOString();
  const folio = manifiestoActual.folioDonacion;

  guardarManifiesto(manifiestoActual)
    .then(() => registrarBitacora('manifiesto_cerrado', folio, 'Cerrado y firmado, en espera de envío'))
    .then(() => {
      manifiestoActual = null;
      mostrarVistaRecoleccion(false);
      pintarHistorial();
      enviarPendientes();
    })
    .catch((error) => {
      // Si no se pudo guardar, vuelve a ser borrador para poder corregir
      if (manifiestoActual) {
        manifiestoActual.estatusSync = 'en_carga';
        manifiestoActual.timestampCierre = null;
      }
      mostrarErrores(contenedorErrores, [error.message]);
    });
}

function descartarBorrador() {
  if (!confirm('¿Descartar esta recolección? Se borrarán sus lotes.')) {
    return;
  }

  const folio = manifiestoActual.folioDonacion;

  eliminarManifiesto(folio)
    .then(() => registrarBitacora('borrador_eliminado', folio, 'Descartado por el recolector'))
    .then(() => {
      manifiestoActual = null;
      mostrarVistaRecoleccion(false);
      pintarHistorial();
    })
    .catch((error) => alert(error.message));
}

// Agrega junto al botón de cerrar la zona de errores y el botón de descartar
function prepararBotonesCierre() {
  const botonCerrar = porId('boton-cerrar-manifiesto');
  const errores = document.createElement('div');
  errores.id = 'errores-cierre';
  errores.className = 'errores';

  botonCerrar.before(errores);
  botonCerrar.after(nuevoBoton('Descartar borrador', descartarBorrador));
  botonCerrar.addEventListener('click', cerrarManifiesto);
}

// ---------- 7. Historial y tablero ----------

function textoManifiesto(manifiesto) {
  const sucursal = listaSucursales.find((s) => s.idSucursal === manifiesto.idSucursal);
  const nombre = sucursal ? sucursal.sucursal : manifiesto.idSucursal;
  return manifiesto.folioDonacion + ' - ' + nombre + ' - ' + manifiesto.lotes.length +
    ' lote(s) - ' + TEXTO_ESTATUS[manifiesto.estatusSync];
}

function pintarListaManifiestos(manifiestos) {
  const contenedor = porId('lista-manifiestos');
  contenedor.innerHTML = '';

  if (manifiestos.length === 0) {
    contenedor.appendChild(nuevoParrafo('Aún no hay manifiestos.'));
    return;
  }

  const lista = document.createElement('ul');

  // getAll los da por folio ascendente (DON-fecha): al revés quedan los más nuevos arriba
  manifiestos.slice().reverse().forEach((manifiesto) => {
    const item = document.createElement('li');
    item.textContent = textoManifiesto(manifiesto);
    lista.appendChild(item);
  });

  contenedor.appendChild(lista);
}

function pintarHistorial() {
  return obtenerTodosLosManifiestos()
    .then((manifiestos) => {
      pintarListaManifiestos(manifiestos);
      const resumen = resumirPorCategoria(manifiestos, listaCategorias);
      renderizarTablero(resumen, porId('zona-tablero'), numeroDespensas);
    })
    .catch((error) => console.error('No se pudo pintar el historial:', error));
}

// La lista y el número de despensas van antes del tablero (renderizarTablero borra su contenedor)
function prepararHistorial() {
  const lista = document.createElement('div');
  lista.id = 'lista-manifiestos';

  const etiqueta = document.createElement('label');
  etiqueta.textContent = 'Número de despensas';
  const entrada = document.createElement('input');
  entrada.type = 'number';
  entrada.min = '1';
  entrada.value = numeroDespensas;
  entrada.addEventListener('change', () => {
    numeroDespensas = Number(entrada.value) || 1;
    pintarHistorial();
  });
  etiqueta.appendChild(entrada);

  porId('zona-tablero').before(lista, etiqueta);
}

// ---------- Arranque ----------

// Si la app se cerró a media recolección, retoma el borrador guardado
function retomarBorrador() {
  return obtenerTodosLosManifiestos().then((manifiestos) => {
    const borrador = manifiestos.find((manifiesto) => manifiesto.estatusSync === 'en_carga');

    if (borrador) {
      manifiestoActual = borrador;
      abrirRecoleccion();
    }
  });
}

function iniciarApp() {
  mostrarVistaRecoleccion(false);
  actualizarBadgeRed();
  window.addEventListener('online', actualizarBadgeRed);
  window.addEventListener('offline', actualizarBadgeRed);
  prepararBotonesCierre();
  prepararHistorial();

  cargarCatalogos()
    .then(() => {
      pintarInicio();
      return retomarBorrador();
    })
    .then(() => pintarHistorial())
    .catch((error) => alert('No se pudo iniciar la app: ' + error.message));

  // 8. Cuando el SW (o el respaldo online) sincroniza, se vuelve a pintar el historial
  iniciarSincronizacionCliente(pintarHistorial);
}

iniciarApp();
