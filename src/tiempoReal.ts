import { io, type Socket } from "socket.io-client";
import { REALTIME_URL } from "./config";
import { esperarConexion } from "./esperarConexion";
import { auth } from "./firebase";
import type { Mensaje, MensajeFijado, ParVideo, Persona } from "./tipos";

// Cliente del servidor de tiempo real (backend-realtime, Socket.IO).
//
// Lo que el navegador ENVÍA (cada evento recibe un acuse { ok, error? }):
//   «unirse»  { roomId }          → entrar a la sala; la sala debe existir.
//   «mensaje» { roomId, texto, respondeA? } → escribir en el chat de la sala (respondeA = ID del mensaje al que responde).
//   «salir»   { roomId }          → salir de la sala (la conexión sigue abierta).
//
// Lo que el servidor ENVÍA a quienes están en la sala:
//   «presencia»        { roomId, personas }   → quién está conectado ahora.
//   «mensaje»          { id, uid, username, texto, creadoEn, respondeA? }
//   «sala-eliminada»   { roomId }             → la sala fue eliminada o ya no existe al reingresar.
//   «sala-actualizada» { roomId, nombre }     → cambió el nombre guardado en Firestore.
//   «mensaje-fijado»   { roomId, mensaje }    → el anfitrión fijó un mensaje (o lo quitó: mensaje = null). También al entrar.
//
// Participar y moderar. Contrato: README de backend-realtime. «unirse» puede responder { ok: false, codigo } si hay
// sala de espera (EN_ESPERA) o si el anfitrión sacó a la persona (EXPULSADO).
//   ENVÍA  «mano:estado», «reaccion» y, solo el anfitrión, «anfitrion:*» (ver EventoSala).
//   RECIBE «manos», «reaccion», «moderacion:estado» (solo el anfitrión), «espera:resuelta», «expulsado»,
//          «anfitrion:silenciado», «anfitrion:pantalla-detenida» y «anfitrion:camara-apagada».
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

// En qué quedó mi entrada a la sala.
export type EntradaSala = "dentro" | "espera" | "rechazada" | "expulsado";

export type EventoSala =
  | "mano:estado" // { levantada }
  | "reaccion" // { emoji }
  | "anfitrion:silenciar" // { uid }
  | "anfitrion:fijar-mensaje" // { mensajeId? } (sin mensajeId se quita el fijado)
  | "anfitrion:detener-pantalla" // { uid }
  | "anfitrion:apagar-camara" // { uid }
  | "anfitrion:bajar-mano" // { uid }
  | "anfitrion:expulsar" // { uid }
  | "anfitrion:readmitir" // { uid }
  | "anfitrion:sala-espera" // { activa }
  | "anfitrion:admitir"; // { uid, aceptar }

export interface Reaccion {
  uid: string;
  username: string;
  emoji: string;
}

export interface EstadoModeracion {
  salaEspera: boolean;
  esperando: Persona[];
  expulsados: Persona[];
}

// Lo que el anfitrión le hizo a mi micrófono o a mi pantalla.
export type OrdenAnfitrion = "silenciado" | "pantalla-detenida" | "camara-apagada";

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
  // Entra a la sala, o dice por qué todavía no. Si falla, rechaza con un Error cuyo mensaje se puede mostrar tal cual.
  unirse: (roomId: string) => Promise<EntradaSala>;
  // Envía un mensaje (con «respondeA» = ID del mensaje al que responde, si es una respuesta). Rechaza con un Error cuyo mensaje
  // se puede mostrar tal cual.
  enviar: (roomId: string, texto: string, respondeA?: string) => Promise<void>;
  salir: (roomId: string) => void;
  // Cada alXxx devuelve la función que quita el oyente.
  alMensaje: (oyente: (mensaje: Mensaje) => void) => () => void;
  alPresencia: (oyente: (personas: Persona[]) => void) => () => void;
  alSalaEliminada: (oyente: () => void) => () => void;
  alSalaActualizada: (oyente: (nombre: string) => void) => () => void;
  // El anfitrión fijó, cambió o quitó el mensaje fijado (null = ninguno). También llega al entrar a la sala.
  alMensajeFijado: (oyente: (mensaje: MensajeFijado | null) => void) => () => void;
  alEstado: (oyente: (estado: EstadoConexion) => void) => () => void;
  // Tras una caída de la conexión, avisa cuando ya se volvió a entrar a la sala (con otro socketId).
  alReunida: (oyente: (roomId: string) => void) => () => void;
  cerrar: () => void;

  // ---- Participar y moderar ----
  // Rechaza con un Error cuyo mensaje se puede mostrar tal cual.
  enviarAccion: (roomId: string, evento: EventoSala, datos?: object) => Promise<void>;
  // Cambió mi entrada después de «unirse»: me aceptaron, no me aceptaron o me sacaron.
  alEntrada: (oyente: (entrada: EntradaSala) => void) => () => void;
  alManos: (oyente: (uids: string[]) => void) => () => void;
  alReaccion: (oyente: (reaccion: Reaccion) => void) => () => void;
  alModeracion: (oyente: (estado: EstadoModeracion) => void) => () => void;
  alOrdenAnfitrion: (oyente: (orden: OrdenAnfitrion) => void) => () => void;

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

// Envía un evento y espera el acuse, diga lo que diga.
async function pedirAcuse(socket: Socket, evento: string, datos: unknown): Promise<Acuse> {
  if (!socket.connected) throw new Error(ERROR_SIN_CONEXION);
  try {
    return (await socket.timeout(ESPERA_ACUSE_MS).emitWithAck(evento, datos)) as Acuse;
  } catch {
    throw new Error(ERROR_GENERAL); // el servidor no respondió a tiempo
  }
}

// Igual, pero si el servidor responde ok: false, rechaza con su mensaje.
// Devuelve el acuse completo (algunos traen datos, como el de «webrtc:entrar»).
async function emitir(socket: Socket, evento: string, datos: unknown): Promise<Acuse> {
  const acuse = await pedirAcuse(socket, evento, datos);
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

function leerPersonas(valor: unknown): Persona[] {
  return (Array.isArray(valor) ? valor : [])
    .filter((p) => esObjeto(p) && typeof p.uid === "string" && typeof p.username === "string")
    .map((p) => ({ uid: p.uid, username: p.username, avatar: typeof p.avatar === "number" ? p.avatar : 0 }));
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
  const entradas = crearOyentes<EntradaSala>();
  const manos = crearOyentes<string[]>();
  const reacciones = crearOyentes<Reaccion>();
  const moderacion = crearOyentes<EstadoModeracion>();
  const ordenes = crearOyentes<OrdenAnfitrion>();
  const fijados = crearOyentes<MensajeFijado | null>();
  const unidas = new Set<string>(); // salas a las que hay que volver a entrar si se cae la conexión
  const esperando = new Set<string>(); // salas en las que espero que me acepten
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

  // Pide entrar y deja anotado en qué quedó.
  const intentarUnirse = async (roomId: string): Promise<EntradaSala> => {
    const acuse = await pedirAcuse(socket, "unirse", { roomId });
    const entrada = acuse.ok ? "dentro" : acuse.codigo === "EN_ESPERA" ? "espera" : acuse.codigo === "EXPULSADO" ? "expulsado" : null;
    if (!entrada) throw new Error(acuse.error || ERROR_GENERAL);
    unidas.delete(roomId);
    esperando.delete(roomId);
    if (entrada === "dentro") unidas.add(roomId);
    if (entrada === "espera") esperando.add(roomId);
    return entrada;
  };

  socket.on("connect", () => {
    // Tras una caída, el servidor ya no sabe en qué salas estábamos: se vuelve a entrar.
    // Con el aviso «reunida», la videollamada sabe que puede volver a entrar (el socketId ya es otro).
    if (habiaConectado) {
      for (const roomId of [...unidas, ...esperando]) {
        const estabaDentro = unidas.has(roomId);
        intentarUnirse(roomId)
          .then((entrada) => {
            if (estabaDentro && entrada === "dentro") reunida.avisar(roomId);
            entradas.avisar(entrada); // pudo cambiar mientras no había conexión
          })
          .catch(() => undefined);
      }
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
  socket.on("mensaje-fijado", (datos: unknown) => {
    const m = esObjeto(datos) && esObjeto(datos.mensaje) ? datos.mensaje : null;
    const valido = m && [m.id, m.uid, m.username, m.texto, m.creadoEn].every((c) => typeof c === "string");
    fijados.avisar(valido ? (m as unknown as MensajeFijado) : null);
  });
  socket.on("sala-actualizada", (datos: { nombre?: string }) => {
    if (typeof datos?.nombre === "string") actualizada.avisar(datos.nombre);
  });

  // Participar y moderar.
  socket.on("espera:resuelta", (datos: { roomId?: string; admitida?: boolean }) => {
    const roomId = datos?.roomId;
    if (typeof roomId !== "string" || !esperando.has(roomId)) return;
    if (datos.admitida) {
      intentarUnirse(roomId).then(entradas.avisar, () => undefined); // si se cae la conexión, se reintenta al volver
    } else {
      esperando.delete(roomId);
      entradas.avisar("rechazada");
    }
  });
  socket.on("expulsado", (datos: { roomId?: string }) => {
    if (typeof datos?.roomId !== "string" || !unidas.delete(datos.roomId)) return;
    entradas.avisar("expulsado");
  });
  socket.on("manos", (datos: { manos?: unknown }) => {
    if (Array.isArray(datos?.manos)) manos.avisar(datos.manos.filter((uid) => typeof uid === "string"));
  });
  socket.on("reaccion", (datos: unknown) => {
    if (!esObjeto(datos) || typeof datos.uid !== "string" || typeof datos.username !== "string" || typeof datos.emoji !== "string") return;
    reacciones.avisar({ uid: datos.uid, username: datos.username, emoji: datos.emoji });
  });
  socket.on("moderacion:estado", (datos: unknown) => {
    if (!esObjeto(datos)) return;
    moderacion.avisar({ salaEspera: datos.salaEspera === true, esperando: leerPersonas(datos.esperando), expulsados: leerPersonas(datos.expulsados) });
  });
  socket.on("anfitrion:silenciado", () => ordenes.avisar("silenciado"));
  socket.on("anfitrion:pantalla-detenida", () => ordenes.avisar("pantalla-detenida"));
  socket.on("anfitrion:camara-apagada", () => ordenes.avisar("camara-apagada"));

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
      return intentarUnirse(roomId);
    },
    enviar: async (roomId, texto, respondeA) => {
      await emitir(socket, "mensaje", { roomId, texto, ...(respondeA ? { respondeA } : {}) });
    },
    salir(roomId) {
      unidas.delete(roomId);
      esperando.delete(roomId);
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
      esperando.clear();
      socket.disconnect();
    },

    enviarAccion: async (roomId, evento, datos = {}) => {
      await emitir(socket, evento, { ...datos, roomId });
    },
    alEntrada: entradas.agregar,
    alManos: manos.agregar,
    alReaccion: reacciones.agregar,
    alModeracion: moderacion.agregar,
    alOrdenAnfitrion: ordenes.agregar,
    alMensajeFijado: fijados.agregar,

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
