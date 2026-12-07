// Jiménez Ureña Ángel Sebastián - Integrante 1 – Arquitectura base, Cache API e instalabilidad

// Guarda el evento beforeinstallprompt para lanzarlo cuando el usuario toque "Instalar"
let eventoInstalacionDiferido = null;

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  navigator.serviceWorker.register('./sw.js')
    .catch((error) => console.error('No se pudo registrar el Service Worker:', error));
}

// iPadOS se presenta como Mac, por eso también se revisa la pantalla táctil
function esIOS() {
  const esIPhoneOIPad = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const esIPadModerno = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return esIPhoneOIPad || esIPadModerno;
}

// Ya instalada: se abre sin barra del navegador (standalone)
function estaInstalada() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone === true;
}

function obtenerBannerInstalacion() {
  return document.getElementById('banner-instalacion');
}

function ocultarBannerInstalacion() {
  const banner = obtenerBannerInstalacion();
  banner.hidden = true;
  banner.innerHTML = '';
}

function crearBotonInstalacion(texto, alTocar) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.textContent = texto;
  boton.addEventListener('click', alTocar);
  return boton;
}

function mostrarBannerInstalacion(textoMensaje, botones) {
  const banner = obtenerBannerInstalacion();
  const mensaje = document.createElement('p');
  mensaje.textContent = textoMensaje;

  banner.innerHTML = '';
  banner.appendChild(mensaje);
  botones.forEach((boton) => banner.appendChild(boton));
  banner.hidden = false;
}

// Android y escritorio: muestra el diálogo nativo que guardamos
function instalarApp() {
  if (!eventoInstalacionDiferido) {
    return;
  }

  eventoInstalacionDiferido.prompt();
  eventoInstalacionDiferido.userChoice.then(() => {
    // El evento solo se puede usar una vez, acepte o no
    eventoInstalacionDiferido = null;
    ocultarBannerInstalacion();
  });
}

function mostrarBotonInstalar() {
  mostrarBannerInstalacion('Instala la app para usarla sin conexión en la ruta.', [
    crearBotonInstalacion('Instalar app', instalarApp),
    crearBotonInstalacion('Ahora no', ocultarBannerInstalacion)
  ]);
}

// iOS (Safari) no tiene beforeinstallprompt: solo se puede explicar el paso manual
function mostrarInstruccionesIOS() {
  mostrarBannerInstalacion(
    'Para instalar en iPhone o iPad: toca el botón Compartir (cuadro con flecha hacia arriba) y elige "Agregar a inicio".',
    [crearBotonInstalacion('Entendido', ocultarBannerInstalacion)]
  );
}

window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault(); // evita el mini aviso automático del navegador
  eventoInstalacionDiferido = evento;
  mostrarBotonInstalar();
});

window.addEventListener('appinstalled', () => {
  eventoInstalacionDiferido = null;
  ocultarBannerInstalacion();
});

function iniciarInstalacion() {
  registrarServiceWorker();

  if (esIOS() && !estaInstalada()) {
    mostrarInstruccionesIOS();
  }
}

iniciarInstalacion();
