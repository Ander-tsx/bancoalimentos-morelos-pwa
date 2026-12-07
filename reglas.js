// Garcia Quiroz Gaspar Andres - Integrante 4 – Lógica de Negocio, Clasificador de Perecederos y Tablero de Acopio

const MS_POR_DIA = 24 * 60 * 60 * 1000;
const DIAS_CONSUMO_INMEDIATO = 2;

// RN-02: semáforo sanitario según los días que le quedan al producto
function diasRestantes(fechaCaducidad, hoy) {
  const ahora = hoy || new Date();
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const caducidad = new Date(fechaCaducidad + 'T00:00:00');

  return Math.round((caducidad - inicioHoy) / MS_POR_DIA);
}

function evaluarCaducidad(fechaCaducidad, hoy) {
  const dias = diasRestantes(fechaCaducidad, hoy);

  if (isNaN(dias)) {
    return null;
  }

  if (dias < 0) {
    return { diasRestantes: dias, estadoSanitario: 'merma_descarte', color: 'rojo' };
  }

  if (dias <= DIAS_CONSUMO_INMEDIATO) {
    return { diasRestantes: dias, estadoSanitario: 'consumo_inmediato', color: 'naranja' };
  }

  return { diasRestantes: dias, estadoSanitario: 'apto', color: 'verde' };
}

// RN-03: peso neto aprovechable
function calcularPesoNeto(pesoBrutoKg, pesoMermaKg) {
  return Math.round((pesoBrutoKg - pesoMermaKg) * 100) / 100;
}

// RN-03 y RN-04: devuelve la lista de errores del lote (vacía si es válido)
function validarLote(lote, categoria) {
  const errores = [];

  if (!lote.descripcionProducto) {
    errores.push('Escribe la descripción del producto.');
  }

  if (!(lote.cantidadCajas >= 1)) {
    errores.push('La cantidad de cajas debe ser al menos 1.');
  }

  if (!(lote.pesoBrutoKg > 0)) {
    errores.push('El peso bruto debe ser mayor a 0.');
  }

  if (lote.pesoMermaKg < 0) {
    errores.push('La merma no puede ser negativa.');
  }

  if (lote.pesoMermaKg > lote.pesoBrutoKg) {
    errores.push('La merma no puede ser mayor al peso bruto.');
  }

  if (!lote.fechaCaducidad || !evaluarCaducidad(lote.fechaCaducidad)) {
    errores.push('Indica una fecha de caducidad válida.');
  }

  if (categoria && categoria.requiereRefrigeracion && !lote.cadenaFrioConfirmada) {
    errores.push('Confirma la temperatura de transporte (cadena de frío).');
  }

  return errores;
}

// RN-01: validación de presencia en el andén
const PRECISION_MAXIMA_METROS = 50;
const DISTANCIA_MAXIMA_METROS = 150;
const RADIO_TIERRA_METROS = 6371000;

function aRadianes(grados) {
  return grados * Math.PI / 180;
}

// Fórmula de Haversine entre dos puntos { lat, lng }
function distanciaMetros(a, b) {
  const dLat = aRadianes(b.lat - a.lat);
  const dLng = aRadianes(b.lng - a.lng);

  const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(aRadianes(a.lat)) * Math.cos(aRadianes(b.lat)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return 2 * RADIO_TIERRA_METROS * Math.asin(Math.sqrt(h));
}

// coordenadas: { lat, lng, precisionMetros } o null si el GPS falló
function clasificarUbicacion(coordenadas, sucursal) {
  if (!coordenadas || coordenadas.precisionMetros > PRECISION_MAXIMA_METROS) {
    return 'manual_anden';
  }

  const anden = { lat: sucursal.latitudAnden, lng: sucursal.longitudAnden };

  if (distanciaMetros(coordenadas, anden) > DISTANCIA_MAXIMA_METROS) {
    return 'fuera_rango';
  }

  return 'en_anden';
}

// Arma el lote final con peso neto y estado sanitario ya calculados
function construirLote(datos, categoria) {
  const errores = validarLote(datos, categoria);

  if (errores.length > 0) {
    return { lote: null, errores: errores };
  }

  const caducidad = evaluarCaducidad(datos.fechaCaducidad);

  return {
    lote: {
      idLote: datos.idLote,
      idCategoria: datos.idCategoria,
      descripcionProducto: datos.descripcionProducto,
      cantidadCajas: datos.cantidadCajas,
      pesoBrutoKg: datos.pesoBrutoKg,
      pesoMermaKg: datos.pesoMermaKg,
      pesoNetoAprovechableKg: calcularPesoNeto(datos.pesoBrutoKg, datos.pesoMermaKg),
      fechaCaducidad: datos.fechaCaducidad,
      estadoSanitario: caducidad.estadoSanitario
    },
    errores: []
  };
}

// Totales de la donación. Un lote caducado no suma al peso aprovechable.
function calcularTotales(lotes) {
  const totales = { pesoBrutoKg: 0, pesoMermaKg: 0, pesoAprovechableKg: 0 };

  lotes.forEach((lote) => {
    totales.pesoBrutoKg += lote.pesoBrutoKg;
    totales.pesoMermaKg += lote.pesoMermaKg;

    if (lote.estadoSanitario !== 'merma_descarte') {
      totales.pesoAprovechableKg += lote.pesoNetoAprovechableKg;
    }
  });

  totales.pesoBrutoKg = Math.round(totales.pesoBrutoKg * 100) / 100;
  totales.pesoMermaKg = Math.round(totales.pesoMermaKg * 100) / 100;
  totales.pesoAprovechableKg = Math.round(totales.pesoAprovechableKg * 100) / 100;

  return totales;
}

// RN-05: la foto es obligatoria con más de 15% de merma o con 0 kg donados
const PORCENTAJE_MERMA_PARA_FOTO = 0.15;

function requiereEvidenciaFoto(lotes) {
  const totales = calcularTotales(lotes);

  if (totales.pesoBrutoKg === 0) {
    return true;
  }

  return totales.pesoMermaKg > totales.pesoBrutoKg * PORCENTAJE_MERMA_PARA_FOTO;
}

// RN-07: un manifiesto sincronizado ya no se puede modificar
function puedeEditarse(manifiesto) {
  return manifiesto.estatusSync !== 'sincronizado';
}

// Revisa todo antes de cerrar el manifiesto. Devuelve la lista de errores.
function evaluarCierre(manifiesto) {
  const errores = [];
  const lotes = manifiesto.lotes || [];

  if (!puedeEditarse(manifiesto)) {
    errores.push('El manifiesto ya fue sincronizado y no se puede modificar.');
    return errores;
  }

  if (manifiesto.validacionUbicacion === 'fuera_rango' && !manifiesto.observacionesRecoleccion) {
    errores.push('Estás fuera del rango del andén: escribe una justificación.');
  }

  if (manifiesto.validacionUbicacion === 'manual_anden' && !manifiesto.folioAccesoProveedor) {
    errores.push('Captura el folio de acceso de proveedores de la tienda.');
  }

  if (requiereEvidenciaFoto(lotes) && !manifiesto.evidenciaFotoBase64) {
    errores.push('Falta la fotografía de evidencia.');
  }

  return errores;
}
