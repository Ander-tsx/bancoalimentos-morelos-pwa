// Garcia Quiroz Gaspar Andres - Integrante 4 – Lógica de Negocio, Clasificador de Perecederos y Tablero de Acopio

const COLOR_POR_ESTADO = {
  apto: 'verde',
  consumo_inmediato: 'naranja',
  merma_descarte: 'rojo'
};

const TEXTO_POR_ESTADO = {
  apto: 'Apto',
  consumo_inmediato: 'Consumo inmediato',
  merma_descarte: 'Merma / descarte'
};

function crearCampo(textoEtiqueta, tipo) {
  const etiqueta = document.createElement('label');
  etiqueta.textContent = textoEtiqueta;

  const entrada = document.createElement('input');
  entrada.type = tipo;
  etiqueta.appendChild(entrada);

  return { etiqueta: etiqueta, entrada: entrada };
}

// Formulario para capturar un lote. Al guardarlo válido llama a alGuardarLote(lote).
function renderizarFormularioLote(contenedor, categorias, alGuardarLote) {
  const formulario = document.createElement('form');
  formulario.className = 'form-lote';

  const etiquetaCategoria = document.createElement('label');
  etiquetaCategoria.textContent = 'Categoría';
  const selectCategoria = document.createElement('select');

  categorias.forEach((categoria) => {
    const opcion = document.createElement('option');
    opcion.value = categoria.idCategoria;
    opcion.textContent = categoria.nombreCategoria;
    selectCategoria.appendChild(opcion);
  });
  etiquetaCategoria.appendChild(selectCategoria);

  const descripcion = crearCampo('Producto', 'text');
  const cajas = crearCampo('Cajas', 'number');
  const pesoBruto = crearCampo('Peso bruto (kg)', 'number');
  const pesoMerma = crearCampo('Merma (kg)', 'number');
  const fecha = crearCampo('Fecha de caducidad', 'date');
  const frio = crearCampo('Temperatura de transporte confirmada (cadena de frío)', 'checkbox');

  cajas.entrada.min = '1';
  pesoBruto.entrada.step = 'any';
  pesoMerma.entrada.step = 'any';
  pesoMerma.entrada.defaultValue = '0';

  const semaforo = document.createElement('div');
  const pesoNeto = document.createElement('div');
  const mensajes = document.createElement('div');
  mensajes.className = 'errores';

  const boton = document.createElement('button');
  boton.type = 'submit';
  boton.textContent = 'Agregar lote';

  [etiquetaCategoria, descripcion.etiqueta, cajas.etiqueta, pesoBruto.etiqueta,
    pesoMerma.etiqueta, fecha.etiqueta, frio.etiqueta, semaforo, pesoNeto, mensajes, boton]
    .forEach((elemento) => formulario.appendChild(elemento));

  function categoriaElegida() {
    return categorias.find((categoria) => categoria.idCategoria === selectCategoria.value);
  }

  // Semáforo, peso neto y casilla de cadena de frío se actualizan mientras se escribe
  function actualizarVistaPrevia() {
    const categoria = categoriaElegida();
    frio.etiqueta.hidden = !(categoria && categoria.requiereRefrigeracion);

    const caducidad = fecha.entrada.value ? evaluarCaducidad(fecha.entrada.value) : null;

    if (caducidad) {
      semaforo.className = 'semaforo ' + caducidad.color;
      semaforo.textContent = TEXTO_POR_ESTADO[caducidad.estadoSanitario] +
        ' (' + caducidad.diasRestantes + ' días)';
    } else {
      semaforo.className = 'semaforo';
      semaforo.textContent = 'Indica la fecha de caducidad';
    }

    const bruto = Number(pesoBruto.entrada.value);
    const merma = Number(pesoMerma.entrada.value);

    if (bruto > 0 && merma >= 0 && merma <= bruto) {
      pesoNeto.textContent = 'Peso neto aprovechable: ' + calcularPesoNeto(bruto, merma) + ' kg';
    } else {
      pesoNeto.textContent = 'Peso neto aprovechable: -';
    }
  }

  formulario.addEventListener('input', actualizarVistaPrevia);
  formulario.addEventListener('change', actualizarVistaPrevia);

  formulario.addEventListener('submit', (e) => {
    e.preventDefault();

    const categoria = categoriaElegida();

    if (!categoria) {
      return;
    }

    const resultado = construirLote({
      idLote: 'L-' + Date.now(),
      idCategoria: categoria.idCategoria,
      descripcionProducto: descripcion.entrada.value.trim(),
      cantidadCajas: Number(cajas.entrada.value),
      pesoBrutoKg: Number(pesoBruto.entrada.value),
      pesoMermaKg: Number(pesoMerma.entrada.value),
      fechaCaducidad: fecha.entrada.value,
      cadenaFrioConfirmada: frio.entrada.checked
    }, categoria);

    mensajes.innerHTML = '';

    if (resultado.errores.length > 0) {
      resultado.errores.forEach((texto) => {
        const parrafo = document.createElement('p');
        parrafo.textContent = texto;
        mensajes.appendChild(parrafo);
      });
      return;
    }

    alGuardarLote(resultado.lote);
    formulario.reset();
    actualizarVistaPrevia();
  });

  contenedor.innerHTML = '';
  contenedor.appendChild(formulario);
  actualizarVistaPrevia();
}

// Lista de los lotes ya capturados, con el color de su semáforo
function renderizarListaLotes(contenedor, lotes) {
  contenedor.innerHTML = '';

  if (lotes.length === 0) {
    const vacio = document.createElement('p');
    vacio.textContent = 'Aún no hay lotes.';
    contenedor.appendChild(vacio);
    return;
  }

  const lista = document.createElement('ul');

  lotes.forEach((lote) => {
    const item = document.createElement('li');
    item.className = 'lote ' + COLOR_POR_ESTADO[lote.estadoSanitario];
    item.textContent = lote.descripcionProducto + ' - ' + lote.cantidadCajas + ' caja(s) - ' +
      lote.pesoNetoAprovechableKg + ' kg netos - ' + TEXTO_POR_ESTADO[lote.estadoSanitario];
    lista.appendChild(item);
  });

  contenedor.appendChild(lista);
}
