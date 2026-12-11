import type SimplePeer from "simple-peer";
import type { ParVideo } from "../tipos";

// Participante SIMULADO de la videollamada (solo modo simulado): es el «otro navegador», pero dentro de esta misma
// pestaña. Se conecta de verdad por WebRTC con simple-peer y envía un dibujo como cámara y, si presenta, otro
// como pantalla en un segundo stream (igual que useVideollamada). Así se ven los estados de la sala sin servidores ni
// otras personas.

const COLORES = ["#6d3fe0", "#0f766e", "#b45309", "#be185d", "#1d4ed8", "#4d7c0f"];

type Dibujo = (lienzo: CanvasRenderingContext2D, ancho: number, alto: number, cuadro: number) => void;

// Un <canvas> que se redibuja varias veces por segundo, convertido en una pista de video.
function crearPista(ancho: number, alto: number, dibujar: Dibujo): MediaStreamTrack {
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const lienzo = canvas.getContext("2d")!;
  let cuadro = 0;
  dibujar(lienzo, ancho, alto, cuadro);
  const pista = canvas.captureStream(10).getVideoTracks()[0];
  const reloj = setInterval(() => {
    if (pista.readyState === "ended") clearInterval(reloj);
    else dibujar(lienzo, ancho, alto, ++cuadro);
  }, 100);
  return pista;
}

const pistaCamara = (par: ParVideo) =>
  crearPista(640, 480, (c, ancho, alto, cuadro) => {
    c.fillStyle = COLORES[par.avatar % COLORES.length];
    c.fillRect(0, 0, ancho, alto);
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.beginPath();
    c.arc(ancho / 2, 190 + Math.sin(cuadro / 8) * 6, 80, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(ancho / 2, alto + 20, 170, 170, 0, 0, Math.PI * 2);
    c.fill();
  });

const pistaPantalla = (par: ParVideo) =>
  crearPista(1280, 720, (c, ancho, alto, cuadro) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, ancho, alto);
    c.fillStyle = "#1e293b";
    c.fillRect(0, 0, ancho, 56);
    c.fillStyle = "#ffffff";
    c.font = "bold 26px sans-serif";
    c.fillText(`Pantalla de ${par.username} (simulada)`, 28, 38);
    c.fillStyle = "#1e293b";
    c.font = "bold 46px sans-serif";
    c.fillText("Integrales por partes", 60, 150);
    c.font = "34px sans-serif";
    ["∫ u dv = u·v − ∫ v du", "1. Elegir u y dv", "2. Derivar u e integrar dv", "3. Reemplazar y resolver"].forEach((texto, i) => c.fillText(texto, 60, 240 + i * 70));
    c.fillStyle = "#6d3fe0";
    c.fillRect(60, 600, (cuadro * 8) % (ancho - 120), 14);
  });

export interface ParticipanteVideo {
  par: ParVideo;
  conectar: (iniciador: boolean, gen?: number) => void;
  recibirSenal: (senal: Record<string, unknown>) => void;
  cambiar: (cambios: Partial<Pick<ParVideo, "camara" | "microfono" | "pantalla">>) => void;
  desconectar: () => void;
  salir: () => void;
}

export function crearParticipanteVideo(
  par: ParVideo,
  Peer: typeof import("../webrtc/simplePeer").default,
  enviarSenal: (senal: Record<string, unknown>) => void,
): ParticipanteVideo {
  const flujo = new MediaStream();
  let peer: SimplePeer.Instance | null = null;
  let genActual = 1;
  let clave: MediaStreamTrack | null = null; // última pista de cámara puesta en la conexión
  let camara: MediaStreamTrack | null = null;
  let pantalla: MediaStream | null = null;
  let pantallaEnviada: MediaStream | null = null; // la que ya está en la conexión

  // Igual que en useVideollamada: la cámara se agrega una vez y luego se reemplaza; la pantalla va en su propio stream.
  function sincronizar() {
    if (par.camara !== (camara !== null)) {
      camara?.stop();
      camara = par.camara ? pistaCamara(par) : null;
      if (peer && clave) peer.replaceTrack(clave, camara as MediaStreamTrack, flujo);
      if (clave && camara) clave = camara;
    }
    if (peer && !clave && camara) {
      peer.addTrack(camara, flujo);
      clave = camara;
    }
    if (par.pantalla !== (pantalla !== null)) {
      pantalla?.getTracks().forEach((pista) => pista.stop());
      pantalla = par.pantalla ? new MediaStream([pistaPantalla(par)]) : null;
    }
    if (!peer || pantalla === pantallaEnviada) return;
    if (pantallaEnviada) peer.removeStream(pantallaEnviada);
    if (pantalla) peer.addStream(pantalla);
    pantallaEnviada = pantalla;
    anunciarPantalla();
  }

  function anunciarPantalla() {
    if (peer?.connected && pantallaEnviada) peer.send(JSON.stringify({ tipo: "pantalla", streamId: pantallaEnviada.id }));
  }

  function desconectar() {
    peer?.removeAllListeners();
    peer?.on("error", () => undefined);
    peer?.destroy();
    peer = null;
    clave = null;
    pantallaEnviada = null;
  }

  function conectar(iniciador: boolean, gen = 1) {
    desconectar();
    genActual = gen;
    const nuevo = new Peer({ initiator: iniciador, trickle: true, config: { iceServers: [] } });
    peer = nuevo;
    nuevo.on("signal", (datos) => enviarSenal({ ...datos, gen }));
    nuevo.on("connect", anunciarPantalla);
    nuevo.on("error", () => undefined);
    sincronizar();
  }

  return {
    par,
    conectar,
    recibirSenal({ gen, reintentar, ...datos }) {
      const numero = typeof gen === "number" ? gen : 1;
      if (reintentar === true) return conectar(true, numero + 1);
      if (!peer || numero > genActual) {
        if (datos.type !== "offer") return;
        conectar(false, numero);
      }
      peer?.signal(datos as SimplePeer.SignalData);
    },
    cambiar(cambios) {
      Object.assign(par, cambios);
      sincronizar();
    },
    desconectar,
    salir() {
      desconectar();
      camara?.stop();
      pantalla?.getTracks().forEach((pista) => pista.stop());
    },
  };
}
