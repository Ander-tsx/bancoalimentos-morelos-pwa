// Teja Carvajal Erick Humberto - Integrante 3 – Sincronización en Segundo Plano y Hardware

// RN-06: máximo 800 px de ancho y JPEG al 70 %
const ANCHO_MAXIMO_FOTO = 800;
const CALIDAD_JPEG = 0.7;

// Pre-permiso: explica para qué es la cámara ANTES de que el navegador pregunte
function mostrarPrePermisoCamara(contenedor) {
  return new Promise((resolve) => {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'tarjeta-permiso';

    const titulo = document.createElement('h3');
    titulo.textContent = 'Foto de evidencia';

    const texto = document.createElement('p');
    texto.textContent = 'Necesitamos una foto de la merma o del andén sin mercancía. La cámara se apaga en cuanto tomas la foto.';

    const botonAceptar = document.createElement('button');
    botonAceptar.type = 'button';
    botonAceptar.textContent = 'Abrir cámara';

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

function mensajeErrorCamara(error) {
  if (error.name === 'NotAllowedError') {
    return 'Permiso de cámara denegado.';
  }

  if (error.name === 'NotFoundError') {
    return 'No se encontró una cámara en el dispositivo.';
  }

  return 'No se pudo abrir la cámara.';
}

// Pide la cámara trasera (environment), sin audio
function abrirCamara() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return Promise.reject(new Error('Este navegador no permite usar la cámara.'));
  }

  return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
}

// Apaga la cámara: sin esto el foco de la cámara se queda encendido
function apagarCamara(stream) {
  stream.getTracks().forEach((track) => track.stop());
}

// RN-06: dibuja el cuadro del video en un canvas que nunca se agrega a la página
function comprimirFoto(video) {
  const escala = Math.min(1, ANCHO_MAXIMO_FOTO / video.videoWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * escala);
  canvas.height = Math.round(video.videoHeight * escala);

  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL('image/jpeg', CALIDAD_JPEG);
}

function crearVideo(stream) {
  const video = document.createElement('video');
  // iOS necesita los tres atributos para mostrar el video dentro de la página
  video.setAttribute('autoplay', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.muted = true;
  video.srcObject = stream;
  return video;
}

function crearBoton(texto) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.textContent = texto;
  return boton;
}

// Abre la cámara, espera a que el usuario capture y devuelve el data URL JPEG
function capturarFotoComprimida(contenedor) {
  return new Promise((resolve, reject) => {
    abrirCamara()
      .then((stream) => {
        const vista = document.createElement('div');
        vista.className = 'vista-camara';

        const video = crearVideo(stream);
        const botonCapturar = crearBoton('Tomar foto');
        const botonCancelar = crearBoton('Cancelar');

        function terminar() {
          apagarCamara(stream);
          vista.remove();
        }

        botonCapturar.addEventListener('click', () => {
          // Si el video aún no tiene tamaño, la cámara no está lista
          if (!video.videoWidth) {
            return;
          }

          const foto = comprimirFoto(video);
          terminar();
          resolve(foto);
        });

        botonCancelar.addEventListener('click', () => {
          terminar();
          reject(new Error('Captura cancelada.'));
        });

        vista.append(video, botonCapturar, botonCancelar);
        contenedor.appendChild(vista);
      })
      .catch((error) => {
        reject(new Error(mensajeErrorCamara(error)));
      });
  });
}
