import type { ClienteSala, EstadoConexion, EstadoMediosRemoto, EstadoPantallaRemoto, SenalRecibida } from "../tiempoReal";
import { MAXIMO_MENSAJE, type Mensaje, type ParVideo, type Persona } from "../tipos";
import { crearParticipanteVideo, type ParticipanteVideo } from "./participanteVideo";
import { existeSala, guardarMensaje } from "./salas";
import { usuarioMock } from "./usuario";

// Servidor de tiempo real SIMULADO en el navegador (VITE_USE_MOCKS=true). Hace lo mismo que backend-realtime:
// «unirse» valida la sala, «mensaje» se guarda y se devuelve a quienes están en la sala, y «presencia» lista a las personas.
//
// Para probar lo que llega «desde afuera» hay ganchos en la consola del navegador (window.salonMock):
//   salonMock.mensaje("Hola", "Juan")   → llega un mensaje de otra persona.
//   salonMock.entra("Ana")  / salonMock.sale("Ana")  → una persona entra o sale de la sala (al entrar a la sala solo estás tú).
//   salonMock.renombrar("Nuevo nombre") → el anfitrión cambió el nombre.
//   salonMock.eliminarSala()            → el anfitrión eliminó la sala.
//   salonMock.estado("reconectando")    → «conectado», «reconectando» o «sin-conexion».
//   salonMock.videollamadaLlena(true)   → la próxima entrada a la videollamada responde que está llena.
//   salonMock.video("Ana", { camara: true, microfono: false }) → Ana entra a la videollamada o cambia su estado.
//   salonMock.presenta("Ana") / salonMock.presenta("Ana", false) → Ana empieza o deja de compartir su pantalla.
//
// Videollamada: el simulador responde al contrato de backend-realtime. Las personas que llegan con «entra» están solo
// en el chat; las que llegan con «video» o «presenta» se conectan de verdad por WebRTC desde esta misma pestaña y
// envían un dibujo (src/mocks/participanteVideo.ts). Para ver la llegada tardía, hay que llamarlas antes de responder
// la ventana de permisos.

const DEMORA_MS = 350;

// Personas conocidas del simulador: no están en la sala al entrar; llegan con salonMock.entra("Juan").
const CONOCIDAS: Persona[] = [
  { uid: "mock-juan", username: "Juan", avatar: 1 },
  { uid: "mock-maria", username: "María", avatar: 2 },
  { uid: "mock-pablo", username: "Pablo", avatar: 3 },
];

interface GanchosMock {
  mensaje: (texto: string, username?: string) => void;
  entra: (username: string) => void;
  sale: (username: string) => void;
  renombrar: (nombre: string) => void;
  eliminarSala: () => void;
  estado: (estado: EstadoConexion) => void;
  videollamadaLlena: (llena: boolean) => void;
  video: (username: string, estado?: { camara?: boolean; microfono?: boolean }) => Promise<void>;
  presenta: (username: string, compartiendo?: boolean) => Promise<void>;
}

const MI_SOCKET = "mock-yo";

declare global {
  interface Window {
    salonMock?: GanchosMock;
  }
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

export function crearClienteMock(): ClienteSala {
  const yoMock = usuarioMock();
  const YO: Persona = { uid: yoMock.uid, username: yoMock.username, avatar: yoMock.avatar };
  const mensajes = new Set<(m: Mensaje) => void>();
  const presencia = new Set<(p: Persona[]) => void>();
  const eliminada = new Set<() => void>();
  const actualizada = new Set<(nombre: string) => void>();
  const estados = new Set<(e: EstadoConexion) => void>();
  let ultimoEstado: EstadoConexion = "conectando";
  let sala = "";
  let otras: Persona[] = []; // al entrar a la sala solo estás tú
  let llena = false;
  // Videollamada simulada.
  const enVideo = new Map<string, ParticipanteVideo>(); // por socketId
  const parEntro = new Set<(d: { roomId: string; par: ParVideo }) => void>();
  const parSalio = new Set<(d: { roomId: string; socketId: string }) => void>();
  const senales = new Set<(d: SenalRecibida) => void>();
  const estadoMedios = new Set<(d: EstadoMediosRemoto) => void>();
  const estadoPantalla = new Set<(d: EstadoPantallaRemoto) => void>();
  let dentro = false; // yo estoy en la videollamada
  let comparto = false;

  const cambiarEstado = (estado: EstadoConexion) => {
    ultimoEstado = estado;
    estados.forEach((oyente) => oyente(estado));
  };
  const avisarPresencia = () => presencia.forEach((oyente) => oyente([YO, ...otras]));
  const persona = (username: string): Persona => CONOCIDAS.find((p) => p.username === username) ?? { uid: `mock-${username}`, username, avatar: 4 };
  const nuevoId = () => `mock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  setTimeout(() => cambiarEstado("conectado"), 300);

  const recibir = (texto: string, persona: Persona) => {
    const mensaje: Mensaje = { id: nuevoId(), uid: persona.uid, username: persona.username, texto, creadoEn: new Date().toISOString() };
    if (sala) guardarMensaje(sala, mensaje);
    mensajes.forEach((oyente) => oyente(mensaje));
  };

  const socketDe = (username: string) => `mock-video-${username}`;
  const salirDeVideo = (username: string) => {
    const socketId = socketDe(username);
    const participante = enVideo.get(socketId);
    if (!participante) return;
    enVideo.delete(socketId);
    participante.salir();
    if (dentro) parSalio.forEach((oyente) => oyente({ roomId: sala, socketId }));
  };
  const entrarEnVideo = async (username: string, camara: boolean, microfono: boolean): Promise<ParticipanteVideo> => {
    const Peer = (await import("../webrtc/simplePeer")).default;
    const socketId = socketDe(username);
    const par: ParVideo = { ...persona(username), socketId, camara, microfono, pantalla: false };
    const participante = crearParticipanteVideo(par, Peer, (senal) => {
      if (dentro) setTimeout(() => senales.forEach((oyente) => oyente({ roomId: sala, de: socketId, senal })), 0);
    });
    enVideo.set(socketId, participante);
    if (dentro) {
      parEntro.forEach((oyente) => oyente({ roomId: sala, par: { ...par } }));
      participante.conectar(true); // quien entra ofrece
    }
    return participante;
  };

  const ganchos: GanchosMock = {
    mensaje: (texto, username = "Juan") =>
      recibir(texto, otras.find((p) => p.username === username) ?? persona(username)),
    entra: (username) => {
      if (!otras.some((p) => p.username === username)) otras = [...otras, persona(username)];
      avisarPresencia();
    },
    sale: (username) => {
      salirDeVideo(username);
      otras = otras.filter((p) => p.username !== username);
      avisarPresencia();
    },
    renombrar: (nombre) => actualizada.forEach((oyente) => oyente(nombre)),
    eliminarSala: () => eliminada.forEach((oyente) => oyente()),
    estado: cambiarEstado,
    videollamadaLlena: (valor) => {
      llena = valor;
    },
    async video(username, { camara, microfono } = {}) {
      ganchos.entra(username);
      const actual = enVideo.get(socketDe(username));
      if (!actual) {
        await entrarEnVideo(username, camara ?? true, microfono ?? true);
        return;
      }
      actual.cambiar({ camara: camara ?? actual.par.camara, microfono: microfono ?? actual.par.microfono });
      const { socketId, camara: conCamara, microfono: conMicrofono } = actual.par;
      if (dentro) estadoMedios.forEach((oyente) => oyente({ roomId: sala, socketId, camara: conCamara, microfono: conMicrofono }));
    },
    async presenta(username, compartiendo = true) {
      ganchos.entra(username);
      const actual = enVideo.get(socketDe(username)) ?? (await entrarEnVideo(username, true, true));
      if (compartiendo && (comparto || [...enVideo.values()].some((p) => p.par.pantalla && p !== actual))) {
        console.warn("[mock] Ya hay una pantalla compartida: solo una persona a la vez.");
        return;
      }
      actual.cambiar({ pantalla: compartiendo });
      if (dentro) estadoPantalla.forEach((oyente) => oyente({ roomId: sala, socketId: actual.par.socketId, compartiendo }));
    },
  };
  window.salonMock = ganchos;

  return {
    async unirse(roomId) {
      await esperar(DEMORA_MS);
      if (ultimoEstado === "sin-conexion") throw new Error("No hay conexión con la sala. Revisa tu internet e inténtalo de nuevo.");
      if (!existeSala(roomId)) throw new Error("Sala no encontrada. Revisa el ID.");
      sala = roomId.trim().toUpperCase();
      avisarPresencia();
    },
    async enviar(roomId, texto) {
      await esperar(150);
      const limpio = texto.trim();
      if (!sala || roomId.trim().toUpperCase() !== sala) throw new Error("Primero únete a la sala.");
      if (ultimoEstado !== "conectado") throw new Error("No hay conexión con la sala. Revisa tu internet e inténtalo de nuevo.");
      if (!limpio) throw new Error("Escribe un mensaje.");
      if (limpio.length > MAXIMO_MENSAJE) throw new Error(`El mensaje es muy largo (máximo ${MAXIMO_MENSAJE} caracteres).`);
      recibir(limpio, YO);
    },
    salir() {
      sala = "";
    },
    alMensaje(oyente) {
      mensajes.add(oyente);
      return () => void mensajes.delete(oyente);
    },
    alPresencia(oyente) {
      presencia.add(oyente);
      return () => void presencia.delete(oyente);
    },
    alSalaEliminada(oyente) {
      eliminada.add(oyente);
      return () => void eliminada.delete(oyente);
    },
    alSalaActualizada(oyente) {
      actualizada.add(oyente);
      return () => void actualizada.delete(oyente);
    },
    alEstado(oyente) {
      oyente(ultimoEstado);
      estados.add(oyente);
      return () => void estados.delete(oyente);
    },
    alReunida: () => () => undefined, // el simulador no se cae
    async entrarVideollamada(roomId) {
      await esperar(150);
      if (!sala || roomId.trim().toUpperCase() !== sala) throw new Error("Primero debes entrar a la sala.");
      if (llena) throw new Error("La videollamada está llena (máximo 6 personas). Puedes seguir usando el chat.");
      dentro = true;
      return { iceServers: [], pares: [...enVideo.values()].map((p) => ({ ...p.par })) };
    },
    async enviarSenal(_roomId, para, senal) {
      const participante = enVideo.get(para);
      if (!participante) throw new Error("Esa persona ya no está en la videollamada.");
      participante.recibirSenal(senal as Record<string, unknown>);
    },
    async enviarEstadoMedios() {}, // nadie más lo ve
    async enviarEstadoPantalla(_roomId, compartiendo) {
      await esperar(100);
      const otra = compartiendo && [...enVideo.values()].find((p) => p.par.pantalla);
      if (otra) throw new Error(`${otra.par.username} ya está compartiendo su pantalla. Espera a que termine.`);
      comparto = compartiendo;
      estadoPantalla.forEach((oyente) => oyente({ roomId: sala, socketId: MI_SOCKET, compartiendo }));
    },
    async salirVideollamada() {
      dentro = false;
      comparto = false;
      enVideo.forEach((p) => p.desconectar());
    },
    alParEntro(oyente) {
      parEntro.add(oyente);
      return () => void parEntro.delete(oyente);
    },
    alSenal(oyente) {
      senales.add(oyente);
      return () => void senales.delete(oyente);
    },
    alParSalio(oyente) {
      parSalio.add(oyente);
      return () => void parSalio.delete(oyente);
    },
    alEstadoMedios(oyente) {
      estadoMedios.add(oyente);
      return () => void estadoMedios.delete(oyente);
    },
    alEstadoPantalla(oyente) {
      estadoPantalla.add(oyente);
      return () => void estadoPantalla.delete(oyente);
    },
    cerrar() {
      enVideo.forEach((p) => p.salir());
      enVideo.clear();
      sala = "";
      // Solo se quitan los ganchos propios: otra conexión (por ejemplo, la de React en desarrollo) puede haber puesto los suyos.
      if (window.salonMock === ganchos) delete window.salonMock;
    },
  };
}
