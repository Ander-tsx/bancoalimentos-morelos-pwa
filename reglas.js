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
