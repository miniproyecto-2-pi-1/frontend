import { io, type Socket } from "socket.io-client";
import { REALTIME_URL } from "./config";
import { esperarConexion } from "./esperarConexion";
import { auth } from "./firebase";
import type { Mensaje, ParVideo, Persona } from "./tipos";

// Cliente del servidor de tiempo real (backend-realtime, Socket.IO).
//
// Lo que el navegador ENVÍA (cada evento recibe un acuse { ok, error? }):
//   «unirse»  { roomId }          → entrar a la sala; la sala debe existir.
//   «mensaje» { roomId, texto }   → escribir en el chat de la sala.
//   «salir»   { roomId }          → salir de la sala (la conexión sigue abierta).
//
// Lo que el servidor ENVÍA a quienes están en la sala:
//   «presencia»        { roomId, personas }   → quién está conectado ahora.
//   «mensaje»          { id, uid, username, texto, creadoEn }
//   «sala-eliminada»   { roomId }             → la sala fue eliminada o ya no existe al reingresar.
//   «sala-actualizada» { roomId, nombre }     → cambió el nombre guardado en Firestore.
//
// Videollamada (TS-03). Contrato: backend-realtime/docs/senalizacion-webrtc.md. El navegador ENVÍA, con acuse:
//   «webrtc:entrar» { roomId, camara, microfono } → { ok, iceServers, pares } (pares = los que ya estaban).
//   «webrtc:senal»  { roomId, para, senal }       → oferta, respuesta o candidato ICE para UNA conexión.
//   «medios:estado» { roomId, camara, microfono } → encendí o apagué la cámara o el micrófono.
//   «pantalla:estado» { roomId, compartiendo }    → empiezo o dejo de compartir mi pantalla (una persona a la vez).
//   «webrtc:salir»  { roomId }                    → salgo de la videollamada (sigo en el chat).
// Y RECIBE:
//   «webrtc:par-entro» { roomId, par }  «webrtc:senal» { roomId, de, senal }
//   «webrtc:par-salio» { roomId, socketId }  «medios:estado» { roomId, socketId, camara, microfono }
//   «pantalla:estado» { roomId, socketId, compartiendo }

export type EstadoConexion = "conectando" | "conectado" | "reconectando" | "sin-conexion";

// Acuse de «webrtc:entrar».
export interface EntradaVideollamada {
  iceServers: RTCIceServer[];
  pares: ParVideo[];
}

export interface SenalRecibida {
  roomId: string;
  de: string; // socketId de quien la envió
  senal: Record<string, unknown>;
}

export interface EstadoMediosRemoto {
  roomId: string;
  socketId: string;
  camara: boolean;
  microfono: boolean;
}

export interface EstadoPantallaRemoto {
  roomId: string;
  socketId: string;
  compartiendo: boolean;
}

export interface ClienteSala {
  // Entra a la sala. Rechaza con un Error cuyo mensaje se puede mostrar tal cual.
  unirse: (roomId: string) => Promise<void>;
  // Envía un mensaje. Rechaza con un Error cuyo mensaje se puede mostrar tal cual.
  enviar: (roomId: string, texto: string) => Promise<void>;
  salir: (roomId: string) => void;
  // Cada alXxx devuelve la función que quita el oyente.
  alMensaje: (oyente: (mensaje: Mensaje) => void) => () => void;
  alPresencia: (oyente: (personas: Persona[]) => void) => () => void;
  alSalaEliminada: (oyente: () => void) => () => void;
  alSalaActualizada: (oyente: (nombre: string) => void) => () => void;
  alEstado: (oyente: (estado: EstadoConexion) => void) => () => void;
  // Tras una caída de la conexión, avisa cuando ya se volvió a entrar a la sala (con otro socketId).
  alReunida: (oyente: (roomId: string) => void) => () => void;
  cerrar: () => void;

  // ---- Videollamada (TS-03 / US-12) ----
  // Todas rechazan con un Error cuyo mensaje se puede mostrar tal cual (por ejemplo, «La videollamada está llena…»).
  entrarVideollamada: (roomId: string, camara: boolean, microfono: boolean) => Promise<EntradaVideollamada>;
  enviarSenal: (roomId: string, para: string, senal: object) => Promise<void>;
  enviarEstadoMedios: (roomId: string, camara: boolean, microfono: boolean) => Promise<void>;
  // Pide o devuelve el turno para compartir pantalla (US-14). Si otra persona lo tiene, el error trae su nombre.
  enviarEstadoPantalla: (roomId: string, compartiendo: boolean) => Promise<void>;
  salirVideollamada: (roomId: string) => Promise<void>;
  alParEntro: (oyente: (datos: { roomId: string; par: ParVideo }) => void) => () => void;
  alSenal: (oyente: (datos: SenalRecibida) => void) => () => void;
  alParSalio: (oyente: (datos: { roomId: string; socketId: string }) => void) => () => void;
  alEstadoMedios: (oyente: (datos: EstadoMediosRemoto) => void) => () => void;
  alEstadoPantalla: (oyente: (datos: EstadoPantallaRemoto) => void) => () => void;
}

const USAR_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

const ESPERA_ACUSE_MS = 10_000;
// Al abrir la sala hay que esperar la conexión: en el plan gratuito de Render el servidor puede tardar casi un minuto en despertar.
const ESPERA_CONEXION_MS = 60_000;
export const ERROR_GENERAL = "No pudimos completar la acción. Inténtalo de nuevo.";
const ERROR_SIN_CONEXION = "No hay conexión con la sala. Revisa tu internet e inténtalo de nuevo.";

interface Acuse {
  ok: boolean;
  error?: string;
  [campo: string]: unknown;
}

// Envía un evento y espera el acuse. Si el servidor responde ok: false, rechaza con su mensaje.
// Devuelve el acuse completo (algunos traen datos, como el de «webrtc:entrar»).
async function emitir(socket: Socket, evento: string, datos: unknown): Promise<Acuse> {
  if (!socket.connected) throw new Error(ERROR_SIN_CONEXION);
  let acuse: Acuse;
  try {
    acuse = (await socket.timeout(ESPERA_ACUSE_MS).emitWithAck(evento, datos)) as Acuse;
  } catch {
    throw new Error(ERROR_GENERAL); // el servidor no respondió a tiempo
  }
  if (!acuse.ok) throw new Error(acuse.error || ERROR_GENERAL);
  return acuse;
}

// ---- Lectura de lo que manda el servidor de la videollamada ----
// El servidor ya valida, pero aquí se revisa la forma para no romper la pantalla si algo llega mal.

const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

function leerPar(valor: unknown): ParVideo | null {
  if (!esObjeto(valor)) return null;
  const { socketId, uid, username, avatar, camara, microfono, pantalla } = valor;
  if (typeof socketId !== "string" || typeof uid !== "string" || typeof username !== "string") return null;
  return {
    socketId,
    uid,
    username,
    avatar: typeof avatar === "number" ? avatar : 0,
    camara: camara === true,
    microfono: microfono === true,
    pantalla: pantalla === true, // solo viene mientras comparte
  };
}

function leerEntrada(acuse: Acuse): EntradaVideollamada {
  const iceServers = Array.isArray(acuse.iceServers) ? (acuse.iceServers as RTCIceServer[]) : [];
  const pares = Array.isArray(acuse.pares) ? acuse.pares.map(leerPar).filter((p): p is ParVideo => p !== null) : [];
  return { iceServers, pares };
}

// Mantiene una lista de oyentes y devuelve cómo agregar y quitar.
function crearOyentes<T>() {
  const lista = new Set<(valor: T) => void>();
  return {
    agregar(oyente: (valor: T) => void) {
      lista.add(oyente);
      return () => {
        lista.delete(oyente);
      };
    },
    avisar(valor: T) {
      lista.forEach((oyente) => oyente(valor));
    },
  };
}

function crearClienteReal(): ClienteSala {
  const mensajes = crearOyentes<Mensaje>();
  const presencia = crearOyentes<Persona[]>();
  const eliminada = crearOyentes<void>();
  const actualizada = crearOyentes<string>();
  const estados = crearOyentes<EstadoConexion>();
  const reunida = crearOyentes<string>();
  const parEntro = crearOyentes<{ roomId: string; par: ParVideo }>();
  const senales = crearOyentes<SenalRecibida>();
  const parSalio = crearOyentes<{ roomId: string; socketId: string }>();
  const estadoMedios = crearOyentes<EstadoMediosRemoto>();
  const estadoPantalla = crearOyentes<EstadoPantallaRemoto>();
  const unidas = new Set<string>(); // salas a las que hay que volver a entrar si se cae la conexión
  let ultimoEstado: EstadoConexion = "conectando";
  let habiaConectado = false;

  const cambiarEstado = (estado: EstadoConexion) => {
    ultimoEstado = estado;
    estados.avisar(estado);
  };

  // El idToken se pide en cada (re)conexión: Firebase lo renueva solo.
  const socket: Socket = io(REALTIME_URL, {
    auth: (entregar) => {
      void Promise.resolve(auth?.currentUser?.getIdToken()).then((token) => entregar({ token: token ?? "" }));
    },
    reconnectionDelayMax: 5000,
  });

  socket.on("connect", () => {
    // Tras una caída, el servidor ya no sabe en qué salas estábamos: se vuelve a entrar.
    // Con el aviso «reunida», la videollamada sabe que puede volver a entrar (el socketId ya es otro).
    if (habiaConectado) {
      unidas.forEach(
        (roomId) =>
          void emitir(socket, "unirse", { roomId })
            .then(() => reunida.avisar(roomId))
            .catch(() => undefined),
      );
    }
    habiaConectado = true;
    cambiarEstado("conectado");
  });
  socket.on("disconnect", (motivo) => {
    cambiarEstado(motivo === "io client disconnect" ? "sin-conexion" : "reconectando");
  });
  socket.on("connect_error", (error) => {
    console.warn("[realtime] connect_error:", error.message);
    cambiarEstado(habiaConectado ? "reconectando" : "sin-conexion");
  });
  socket.io.on("reconnect_attempt", () => cambiarEstado("reconectando"));

  socket.on("mensaje", (mensaje: Mensaje) => mensajes.avisar(mensaje));
  socket.on("presencia", (datos: { personas?: Persona[] }) => presencia.avisar(datos.personas ?? []));
  socket.on("sala-eliminada", () => eliminada.avisar());
  socket.on("sala-actualizada", (datos: { nombre?: string }) => {
    if (typeof datos?.nombre === "string") actualizada.avisar(datos.nombre);
  });

  // Videollamada (TS-03).
  socket.on("webrtc:par-entro", (datos: unknown) => {
    if (!esObjeto(datos) || typeof datos.roomId !== "string") return;
    const par = leerPar(datos.par);
    if (par) parEntro.avisar({ roomId: datos.roomId, par });
  });
  socket.on("webrtc:senal", (datos: unknown) => {
    if (!esObjeto(datos) || typeof datos.roomId !== "string" || typeof datos.de !== "string" || !esObjeto(datos.senal)) return;
    senales.avisar({ roomId: datos.roomId, de: datos.de, senal: datos.senal });
  });
  socket.on("webrtc:par-salio", (datos: unknown) => {
    if (!esObjeto(datos) || typeof datos.roomId !== "string" || typeof datos.socketId !== "string") return;
    parSalio.avisar({ roomId: datos.roomId, socketId: datos.socketId });
  });
  socket.on("medios:estado", (datos: unknown) => {
    if (!esObjeto(datos) || typeof datos.roomId !== "string" || typeof datos.socketId !== "string") return;
    const { roomId, socketId } = datos;
    estadoMedios.avisar({ roomId, socketId, camara: datos.camara === true, microfono: datos.microfono === true });
  });
  socket.on("pantalla:estado", (datos: unknown) => {
    if (!esObjeto(datos) || typeof datos.roomId !== "string" || typeof datos.socketId !== "string") return;
    estadoPantalla.avisar({ roomId: datos.roomId, socketId: datos.socketId, compartiendo: datos.compartiendo === true });
  });

  return {
    async unirse(roomId) {
      await esperarConexion(socket, ESPERA_CONEXION_MS, ERROR_SIN_CONEXION);
      await emitir(socket, "unirse", { roomId });
      unidas.add(roomId);
    },
    enviar: async (roomId, texto) => {
      await emitir(socket, "mensaje", { roomId, texto });
    },
    salir(roomId) {
      unidas.delete(roomId);
      if (socket.connected) socket.emit("salir", { roomId });
    },
    alMensaje: mensajes.agregar,
    alPresencia: presencia.agregar,
    alSalaEliminada: (oyente) => eliminada.agregar(() => oyente()),
    alSalaActualizada: actualizada.agregar,
    alEstado(oyente) {
      oyente(ultimoEstado); // quien se suscribe sabe el estado de inmediato
      return estados.agregar(oyente);
    },
    alReunida: reunida.agregar,
    cerrar() {
      unidas.clear();
      socket.disconnect();
    },

    entrarVideollamada: async (roomId, camara, microfono) =>
      leerEntrada(await emitir(socket, "webrtc:entrar", { roomId, camara, microfono })),
    enviarSenal: async (roomId, para, senal) => {
      await emitir(socket, "webrtc:senal", { roomId, para, senal });
    },
    enviarEstadoMedios: async (roomId, camara, microfono) => {
      await emitir(socket, "medios:estado", { roomId, camara, microfono });
    },
    enviarEstadoPantalla: async (roomId, compartiendo) => {
      await emitir(socket, "pantalla:estado", { roomId, compartiendo });
    },
    salirVideollamada: async (roomId) => {
      await emitir(socket, "webrtc:salir", { roomId });
    },
    alParEntro: parEntro.agregar,
    alSenal: senales.agregar,
    alParSalio: parSalio.agregar,
    alEstadoMedios: estadoMedios.agregar,
    alEstadoPantalla: estadoPantalla.agregar,
  };
}

// Crea la conexión con el servidor de tiempo real. Con VITE_USE_MOCKS=true usa un servidor simulado
// en el navegador (src/mocks/tiempoReal.ts) para poder probar sin backend.
export async function conectarTiempoReal(): Promise<ClienteSala> {
  if (USAR_MOCKS) {
    const { crearClienteMock } = await import("./mocks/tiempoReal");
    return crearClienteMock();
  }
  return crearClienteReal();
}
