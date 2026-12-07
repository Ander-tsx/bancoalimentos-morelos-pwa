// Teja Carvajal Erick Humberto - Integrante 3 – Sincronización en Segundo Plano y Hardware

// RN-01: alta precisión, 15 s de espera y sin posiciones viejas guardadas
const OPCIONES_GPS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };

// Traduce el código de error del GPS a un mensaje claro
function mensajeErrorGeo(error) {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Permiso de ubicación denegado.';
  }

  if (error.code === error.TIMEOUT) {
    return 'El GPS tardó demasiado (posible andén subterráneo).';
  }

  return 'Posición no disponible.';
}

// Devuelve una Promesa con { lat, lng, precisionMetros }
function obtenerUbicacionActual() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este dispositivo no tiene GPS disponible.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        resolve({
          lat: posicion.coords.latitude,
          lng: posicion.coords.longitude,
          precisionMetros: Math.round(posicion.coords.accuracy)
        });
      },
      (error) => {
        reject(new Error(mensajeErrorGeo(error)));
      },
      OPCIONES_GPS
    );
  });
}

// Consulta el permiso sin pedirlo: 'granted' | 'denied' | 'prompt'
function consultarEstadoPermisoGeo() {
  return new Promise((resolve) => {
    // Navegadores viejos no tienen Permissions API: asumimos que hay que preguntar
    if (!navigator.permissions || !navigator.permissions.query) {
      resolve('prompt');
      return;
    }

    navigator.permissions.query({ name: 'geolocation' })
      .then((estado) => resolve(estado.state))
      .catch(() => resolve('prompt'));
  });
}

// Pre-permiso: explica para qué es el GPS ANTES de que el navegador pregunte
function mostrarPrePermisoUbicacion(contenedor) {
  return new Promise((resolve) => {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'tarjeta-permiso';

    const titulo = document.createElement('h3');
    titulo.textContent = 'Validar llegada al andén';

    const texto = document.createElement('p');
    texto.textContent = 'Usaremos tu ubicación una sola vez para comprobar que la unidad llegó al andén de la tienda. No rastreamos tu recorrido.';

    const botonAceptar = document.createElement('button');
    botonAceptar.type = 'button';
    botonAceptar.textContent = 'Permitir ubicación';

    const botonRechazar = document.createElement('button');
    botonRechazar.type = 'button';
    botonRechazar.textContent = 'Ahora no';

    botonAceptar.addEventListener('click', () => {
      tarjeta.remove();
      resolve(true);
    });

    botonRechazar.addEventListener('click', () => {
      tarjeta.remove();
      resolve(false);
    });

    tarjeta.append(titulo, texto, botonAceptar, botonRechazar);
    contenedor.appendChild(tarjeta);
  });
}
