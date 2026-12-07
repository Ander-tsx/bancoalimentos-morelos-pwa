// Garcia Quiroz Gaspar Andres - Integrante 4 – Lógica de Negocio, Clasificador de Perecederos y Tablero de Acopio

// Suma por categoría lo aprovechable de los manifiestos cerrados.
// Los borradores (en_carga) y los lotes en merma_descarte no cuentan.
function resumirPorCategoria(manifiestos, categorias) {
  const resumen = categorias.map((categoria) => {
    return {
      idCategoria: categoria.idCategoria,
      nombreCategoria: categoria.nombreCategoria,
      cajas: 0,
      pesoAprovechableKg: 0,
      porcentaje: 0
    };
  });

  manifiestos.forEach((manifiesto) => {
    if (manifiesto.estatusSync === 'en_carga') {
      return;
    }

    (manifiesto.lotes || []).forEach((lote) => {
      if (lote.estadoSanitario === 'merma_descarte') {
        return;
      }

      const fila = resumen.find((item) => item.idCategoria === lote.idCategoria);

      if (fila) {
        fila.cajas += lote.cantidadCajas;
        fila.pesoAprovechableKg += lote.pesoNetoAprovechableKg;
      }
    });
  });

  const totalKg = resumen.reduce((suma, fila) => suma + fila.pesoAprovechableKg, 0);

  resumen.forEach((fila) => {
    fila.pesoAprovechableKg = Math.round(fila.pesoAprovechableKg * 100) / 100;
    fila.porcentaje = totalKg > 0 ? Math.round(fila.pesoAprovechableKg / totalKg * 100) : 0;
  });

  return resumen;
}

// Reparto equitativo: cuántos kg de cada categoría toca en cada despensa
function repartirEnDespensas(resumen, numeroDespensas) {
  const despensas = numeroDespensas > 0 ? numeroDespensas : 1;

  return resumen.map((fila) => {
    return {
      nombreCategoria: fila.nombreCategoria,
      kgPorDespensa: Math.round(fila.pesoAprovechableKg / despensas * 100) / 100
    };
  });
}

function crearCelda(texto) {
  const celda = document.createElement('td');
  celda.textContent = texto;
  return celda;
}

// Dibuja la tabla del tablero dentro del contenedor que reciba
function renderizarTablero(resumen, contenedor, numeroDespensas) {
  const reparto = repartirEnDespensas(resumen, numeroDespensas);
  const tabla = document.createElement('table');
  tabla.className = 'tabla-tablero';

  const encabezado = document.createElement('tr');
  ['Categoría', 'Cajas', 'Kg aprovechables', '% del total', 'Kg por despensa'].forEach((titulo) => {
    const th = document.createElement('th');
    th.textContent = titulo;
    encabezado.appendChild(th);
  });
  tabla.appendChild(encabezado);

  resumen.forEach((fila, indice) => {
    const tr = document.createElement('tr');
    tr.appendChild(crearCelda(fila.nombreCategoria));
    tr.appendChild(crearCelda(fila.cajas));
    tr.appendChild(crearCelda(fila.pesoAprovechableKg));
    tr.appendChild(crearCelda(fila.porcentaje + '%'));
    tr.appendChild(crearCelda(reparto[indice].kgPorDespensa));
    tabla.appendChild(tr);
  });

  contenedor.innerHTML = '';
  contenedor.appendChild(tabla);
}
