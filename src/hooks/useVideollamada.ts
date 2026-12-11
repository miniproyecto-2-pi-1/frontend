import { useCallback, useEffect, useRef, useState } from "react";
import type SimplePeer from "simple-peer";
import type { ClienteSala } from "../tiempoReal";
import type { ParVideo } from "../tipos";
import type { AvisoPresencia } from "./useSalaPersonas";
import type { EstadoMedios } from "./useMediosPropios";

// Videollamada de la sala (US-12) sobre la señalización de backend-realtime (TS-03).
// Contrato: backend-realtime/docs/senalizacion-webrtc.md.
//
// Cómo funciona, en corto:
//   - Malla P2P: una conexión de simple-peer con cada persona de la videollamada. El video y el audio van directo
//     entre navegadores; el servidor solo pasa las señales (ofertas, respuestas y candidatos ICE).
//   - Cada conexión es con una pestaña (socketId), no con una persona (uid).
//   - Quien ENTRA ofrece (initiator: true) a cada par del acuse de «webrtc:entrar». Los que ya estaban crean su
//     conexión (initiator: false) cuando les llega esa primera oferta. Así nunca se cruzan dos ofertas.
//   - Apagar la cámara no cierra la conexión: se reemplaza la pista por nada (replaceTrack) y se avisa con
//     «medios:estado»; al encenderla se vuelve a reemplazar por la pista nueva.
//   - Compartir pantalla (US-14) no toca la cámara: se pide el turno con «pantalla:estado» y, solo si el servidor lo
//     da, la pantalla se agrega a cada conexión como un SEGUNDO MediaStream (y se renegocia). Al detener, se quita.
//   - Para saber cuál de los dos es la pantalla, quien presenta manda el id de ese stream por el canal de datos de la
//     conexión: { tipo: "pantalla", streamId }. Ese id viaja también en el SDP (msid), así que llega igual al otro lado.
//
// Dentro de cada señal se agrega «gen», el número de intento de esa conexión. Si una conexión falla y se rehace,
// las señales viejas que lleguen tarde se descartan. El servidor no lee el contenido de las señales.

export type EstadoConexionPar = "conectando" | "conectado" | "reintentando" | "error";

// Persona de la videollamada vista desde aquí: sus datos, lo que llega de su conexión y cómo va esa conexión.
export interface ParRemoto extends ParVideo {
  flujo: MediaStream | null; // su cámara y su micrófono
  flujoPantalla: MediaStream | null; // la pantalla que comparte (US-14), aparte de la cámara
  conexion: EstadoConexionPar;
  mensaje: string; // listo para mostrar si la conexión falló
  orden: number; // orden de llegada (sirve para elegir la pestaña más reciente de una persona)
}

export type EstadoVideollamada =
  | "esperando" // todavía no se resuelven los permisos, o se va a volver a entrar
  | "entrando"
  | "dentro"
  | "rechazada" // el servidor no dejó entrar (por ejemplo, llena): se sigue con el chat
  | "reconectando" // se cayó la conexión con el servidor; al volver se entra otra vez
  | "terminada"; // la sala fue eliminada

// Lo que se usa de useMediosPropios.
export interface MediosLlamada {
  estado: EstadoMedios;
  flujo: MediaStream | null;
  camara: boolean;
  microfono: boolean;
}

type Tipo = "audio" | "video";
// simple-peer se carga solo al entrar a una videollamada (import dinámico): así no pesa en el resto de la app.
type ClasePeer = typeof import("../webrtc/simplePeer").default;

interface Conexion {
  socketId: string;
  peer: SimplePeer.Instance;
  gen: number;
  iniciador: boolean;
  // Pistas que se agregaron a la conexión (simple-peer las usa como llave para replaceTrack) y pistas que se
  // están enviando ahora (null si la cámara está apagada).
  flujoEnviado: MediaStream | null;
  claves: Record<Tipo, MediaStreamTrack | null>;
  enviadas: Record<Tipo, MediaStreamTrack | null>;
  pantallaEnviada: MediaStream | null; // mi pantalla, si ya se agregó a esta conexión
  // Lo que llega: cada MediaStream por su id, en orden de llegada, y cuál de ellos es la pantalla.
  recibidos: Map<string, MediaStream>;
  idPantalla: string | null; // lo dijo el otro lado por el canal de datos
  sinAviso: boolean; // presenta, pero ese mensaje no llegó a tiempo
  temporizador: ReturnType<typeof setTimeout> | null;
}

const TIPOS: Tipo[] = ["audio", "video"];
const TIEMPO_PARA_CONECTAR_MS = 30_000; // si en este tiempo no conecta, se trata como un fallo
const ESPERA_REINTENTO_MS = 1500;
const MAXIMO_REINTENTOS = 1; // por cada fallo: un reintento rehaciendo la conexión
const DURACION_AVISO_MS = 5000;
const ESPERA_ID_PANTALLA_MS = 2000; // si no llega el id de la pantalla, se toma el último stream recibido
// Mientras comparto, mi cámara se ve en pequeño: se envía así para gastar menos internet.
const CAMARA_REDUCIDA: MediaTrackConstraints = { width: { ideal: 320 }, height: { ideal: 180 }, frameRate: { ideal: 15, max: 15 } };

// Los permisos ya se resolvieron: con cámara y micrófono, con uno solo, o sin nada.
const permisosResueltos = (estado: EstadoMedios) => estado !== "preguntando" && estado !== "pidiendo";

// Solo el nombre del error, nunca SDP, direcciones IP ni candidatos.
const codigoError = (error: unknown) =>
  (typeof error === "object" && error !== null && "code" in error && String((error as { code: unknown }).code)) ||
  (error instanceof Error ? error.name : "DESCONOCIDO");

// Id de la pantalla que anuncia el otro lado, o null si el mensaje es otra cosa.
function leerIdPantalla(datos: unknown): string | null {
  try {
    const mensaje: unknown = JSON.parse(typeof datos === "string" ? datos : new TextDecoder().decode(datos as Uint8Array));
    if (typeof mensaje !== "object" || mensaje === null) return null;
    const { tipo, streamId } = mensaje as { tipo?: unknown; streamId?: unknown };
    return tipo === "pantalla" && typeof streamId === "string" && streamId ? streamId : null;
  } catch {
    return null;
  }
}

const mismasPistas = (flujo: MediaStream | null, pistas: MediaStreamTrack[]) => {
  const actuales = flujo?.getTracks() ?? [];
  return actuales.length === pistas.length && pistas.every((p) => actuales.includes(p));
};

interface Interfaz {
  publicar: (remotos: ParRemoto[]) => void;
  avisar: (texto: string, tipo: AvisoPresencia["tipo"]) => void;
  compartir: (flujo: MediaStream | null) => void; // la pantalla que comparto, o null
}

// Cerrar el selector de pantalla (o no dar permiso) no es un fallo: no cambia nada.
const esCancelacion = (error: unknown) => error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "AbortError");

function mensajePantalla(error: unknown): string {
  const nombre = error instanceof DOMException ? error.name : "";
  if (nombre === "NotFoundError") return "No encontramos ninguna pantalla para compartir.";
  if (nombre === "NotReadableError") return "Tu sistema no dejó capturar esa pantalla. Elige otra ventana o inténtalo de nuevo.";
  return "No pudimos compartir tu pantalla. Inténtalo de nuevo.";
}

// Todo lo que pasa mientras se está en la videollamada de una sala con un cliente. Se crea al montar (o al cambiar
// de sala o de conexión) y se desarma al salir. Es código normal, sin React: la interfaz se entera con «publicar».
function crearSesion(roomId: string, cliente: ClienteSala, medios: { current: MediosLlamada }, interfaz: Interfaz) {
  const conexiones = new Map<string, Conexion>();
  const remotos = new Map<string, ParRemoto>();
  const reintentos = new Map<string, number>();
  const temporizadores = new Set<ReturnType<typeof setTimeout>>();
  let iceServers: RTCIceServer[] = [];
  let Peer: ClasePeer | null = null;
  let orden = 0;
  let activa = false; // true entre una entrada aceptada y la salida
  let turno = 0; // cambia en cada salida: una entrada que responde tarde ya no cuenta
  let estadoEnviado = { camara: false, microfono: false };
  // Pantalla que comparto (US-14). Solo se envía a los demás cuando el servidor da el turno («aceptada»).
  let compartida: { flujo: MediaStream; aceptada: boolean } | null = null;
  // Cámara que bajé de calidad mientras comparto, y cómo estaba antes.
  let reducida: { pista: MediaStreamTrack; antes: MediaTrackConstraints } | null = null;

  const publicar = () => interfaz.publicar([...remotos.values()].sort((a, b) => a.orden - b.orden));

  const cambiar = (socketId: string, cambios: Partial<ParRemoto>) => {
    const actual = remotos.get(socketId);
    if (actual) remotos.set(socketId, { ...actual, ...cambios });
  };

  const esperar = (ms: number, accion: () => void) => {
    const temporizador = setTimeout(() => {
      temporizadores.delete(temporizador);
      accion();
    }, ms);
    temporizadores.add(temporizador);
  };

  // ---------- Pistas propias ----------

  // Pista de mi cámara o de mi micrófono que hay que enviar ahora.
  const pistaActual = (tipo: Tipo): MediaStreamTrack | null =>
    medios.current.flujo?.getTracks().find((p) => p.kind === tipo && p.readyState === "live") ?? null;

  // Deja la conexión enviando lo que hay ahora (cámara, micrófono y pantalla), sin cerrarla:
  //   - cámara y micrófono: si ya se había agregado una pista de ese tipo, se reemplaza (por la nueva o por nada);
  //     si no, se agrega, y simple-peer renegocia solo;
  //   - pantalla: va en su propio MediaStream, que se agrega al compartir y se quita al detener.
  function sincronizarPistas(c: Conexion) {
    for (const tipo of TIPOS) {
      const actual = pistaActual(tipo);
      if (actual === c.enviadas[tipo]) continue;
      try {
        const clave = c.claves[tipo];
        if (clave && c.flujoEnviado) {
          // simple-peer acepta null: el emisor deja de enviar sin cerrar la conexión (RTCRtpSender.replaceTrack(null)).
          c.peer.replaceTrack(clave, actual as MediaStreamTrack, c.flujoEnviado);
          if (actual) c.claves[tipo] = actual;
          c.enviadas[tipo] = actual;
        } else if (actual) {
          const destino = c.flujoEnviado ?? medios.current.flujo ?? new MediaStream();
          c.peer.addTrack(actual, destino);
          c.flujoEnviado = destino;
          c.claves[tipo] = actual;
          c.enviadas[tipo] = actual;
        }
      } catch (error) {
        console.warn("[videollamada] No se pudo actualizar una pista.", { socketId: c.socketId, tipo, codigo: codigoError(error) });
      }
    }
    sincronizarPantalla(c);
  }

  function sincronizarPantalla(c: Conexion) {
    const actual = compartida?.aceptada ? compartida.flujo : null;
    const anterior = c.pantallaEnviada;
    if (actual === anterior) return;
    c.pantallaEnviada = actual;
    try {
      if (anterior) c.peer.removeStream(anterior);
      if (actual) c.peer.addStream(actual);
    } catch (error) {
      console.warn("[videollamada] No se pudo actualizar la pantalla compartida.", { socketId: c.socketId, codigo: codigoError(error) });
    }
    anunciarPantalla(c);
  }

  // Le dice al otro lado cuál de mis streams es la pantalla. Si el canal todavía no abre, se envía al conectar.
  function anunciarPantalla(c: Conexion) {
    if (!c.pantallaEnviada || !c.peer.connected) return;
    try {
      c.peer.send(JSON.stringify({ tipo: "pantalla", streamId: c.pantallaEnviada.id }));
    } catch (error) {
      // No es grave: sin este mensaje, el otro lado toma el último stream recibido como pantalla.
      console.warn("[videollamada] No se pudo anunciar la pantalla compartida.", { socketId: c.socketId, codigo: codigoError(error) });
    }
  }

  // Baja la calidad de la cámara mientras comparto y la deja como estaba al detener. También sirve si mientras tanto
  // enciendo la cámara o cambio de dispositivo. Si el navegador no puede, la cámara sigue como está.
  function ajustarCamara() {
    const pista = compartida?.aceptada ? pistaActual("video") : null;
    if (pista === (reducida?.pista ?? null)) return;
    if (reducida?.pista.readyState === "live") reducida.pista.applyConstraints(reducida.antes).catch(() => undefined);
    reducida = null;
    if (!pista) return;
    const { width, height, frameRate } = pista.getSettings();
    const restricciones = pista.getConstraints();
    reducida = {
      pista,
      antes: {
        ...restricciones,
        ...(width && { width: { ideal: width } }),
        ...(height && { height: { ideal: height } }),
        ...(frameRate && { frameRate: { ideal: frameRate } }),
      },
    };
    pista.applyConstraints({ ...restricciones, ...CAMARA_REDUCIDA }).catch(() => undefined);
  }

  // ---------- Compartir pantalla (US-14) ----------

  // Pide el turno al servidor y, si lo da, agrega la pantalla a todas las conexiones.
  async function pedirTurnoPantalla() {
    const mia = compartida;
    const miTurno = turno;
    if (!mia || !activa) return; // sin conexión con el servidor: se pide al volver a entrar
    try {
      await cliente.enviarEstadoPantalla(roomId, true);
    } catch (error) {
      // Si entretanto se detuvo o se cayó la conexión, este error ya no importa.
      if (compartida !== mia || miTurno !== turno) return;
      detenerPantalla();
      interfaz.avisar(error instanceof Error ? error.message : mensajePantalla(error), "error");
      return;
    }
    if (compartida !== mia || miTurno !== turno) return;
    mia.aceptada = true;
    ajustarCamara();
    conexiones.forEach(sincronizarPistas);
    interfaz.compartir(mia.flujo);
  }

  async function compartirPantalla(flujo: MediaStream) {
    const mia = { flujo, aceptada: false };
    compartida = mia;
    // Botón «Dejar de compartir» del navegador, o se cerró la ventana compartida.
    flujo.getVideoTracks()[0]?.addEventListener("ended", () => {
      if (compartida === mia) detenerPantalla();
    });
    await pedirTurnoPantalla();
  }

  // Suelta la pantalla, devuelve el turno y la quita de las conexiones. La cámara sigue, otra vez en su calidad normal.
  function detenerPantalla() {
    if (!compartida) return;
    compartida.flujo.getTracks().forEach((pista) => pista.stop());
    compartida = null;
    ajustarCamara();
    if (activa) {
      cliente.enviarEstadoPantalla(roomId, false).catch(() => undefined);
      conexiones.forEach(sincronizarPistas);
    }
    interfaz.compartir(null);
  }

  // ---------- Cámara y pantalla que llegan ----------

  // Reparte lo que llega de una persona entre «flujo» (cámara y micrófono) y «flujoPantalla»:
  //   1. la pantalla es el stream cuyo id anunció el otro lado por el canal de datos;
  //   2. si presenta y ese mensaje no llegó, es el último stream de video recibido;
  //   3. todo lo demás es su cámara y su micrófono.
  function repartir(c: Conexion) {
    const remoto = remotos.get(c.socketId);
    if (!remoto || conexiones.get(c.socketId) !== c) return;
    const recibidos = [...c.recibidos.values()];
    const pantalla =
      c.idPantalla !== null
        ? c.recibidos.get(c.idPantalla)
        : remoto.pantalla && c.sinAviso
          ? recibidos.filter((f) => f.getVideoTracks().length > 0).at(-1)
          : undefined;
    const otras = recibidos.filter((f) => f !== pantalla).flatMap((f) => f.getTracks());
    // Una sola pista de cada tipo. Mientras se espera el id puede haber dos de video: la cámara llegó primero.
    const pistas = TIPOS.flatMap((tipo) => otras.find((p) => p.kind === tipo) ?? []);
    // Un MediaStream nuevo solo si cambiaron las pistas: así el <video> se entera y el audio no se corta de más.
    const flujo = mismasPistas(remoto.flujo, pistas) ? remoto.flujo : new MediaStream(pistas);
    cambiar(c.socketId, { flujo, flujoPantalla: pantalla?.getVideoTracks().length ? pantalla : null });
    publicar();
  }

  // Presenta pero no ha dicho cuál stream es la pantalla (por ejemplo, tiene abierta una versión anterior de la
  // aplicación): se le da un momento y luego se toma el último recibido.
  function esperarIdPantalla(c: Conexion) {
    if (c.idPantalla !== null || !remotos.get(c.socketId)?.pantalla) return;
    esperar(ESPERA_ID_PANTALLA_MS, () => {
      if (c.idPantalla !== null || !remotos.get(c.socketId)?.pantalla) return;
      c.sinAviso = true;
      repartir(c);
    });
  }

  // ---------- Conexiones ----------

  function destruir(c: Conexion) {
    if (c.temporizador) clearTimeout(c.temporizador);
    if (conexiones.get(c.socketId) === c) conexiones.delete(c.socketId);
    c.peer.removeAllListeners();
    c.peer.on("error", () => undefined); // un error tardío de una conexión cerrada no debe romper nada
    c.peer.destroy();
  }

  function crearConexion(socketId: string, iniciador: boolean, gen: number): Conexion {
    if (!Peer) throw new Error("simple-peer todavía no está cargado.");
    const peer = new Peer({
      initiator: iniciador,
      trickle: true,
      config: { iceServers },
      // Aunque no tenga cámara ni micrófono, igual recibo el audio y el video de los demás.
      offerOptions: { offerToReceiveAudio: true, offerToReceiveVideo: true },
    });
    const c: Conexion = {
      socketId,
      peer,
      gen,
      iniciador,
      flujoEnviado: null,
      claves: { audio: null, video: null },
      enviadas: { audio: null, video: null },
      pantallaEnviada: null,
      recibidos: new Map(),
      idPantalla: null,
      sinAviso: false,
      temporizador: null,
    };
    conexiones.set(socketId, c);

    peer.on("signal", (datos) => {
      cliente.enviarSenal(roomId, socketId, { ...datos, gen }).catch((error: unknown) => {
        console.warn("[videollamada] No se pudo enviar una señal.", { socketId, motivo: error instanceof Error ? error.message : "" });
      });
    });
    peer.on("track", (_pista: MediaStreamTrack, flujo: MediaStream) => {
      if (!c.recibidos.has(flujo.id)) {
        c.recibidos.set(flujo.id, flujo);
        // El otro lado quitó una pista (dejó de compartir) y ya se renegoció.
        flujo.addEventListener("removetrack", () => {
          if (flujo.getTracks().length === 0 && c.recibidos.get(flujo.id) === flujo) c.recibidos.delete(flujo.id);
          repartir(c);
        });
      }
      esperarIdPantalla(c);
      repartir(c);
    });
    peer.on("data", (datos: unknown) => {
      const id = leerIdPantalla(datos);
      if (id === null) return;
      c.idPantalla = id;
      repartir(c);
    });
    peer.on("connect", () => {
      if (conexiones.get(socketId) !== c) return;
      if (c.temporizador) clearTimeout(c.temporizador);
      reintentos.delete(socketId);
      anunciarPantalla(c); // par nuevo o reconexión: ya abrió el canal de datos
      cambiar(socketId, { conexion: "conectado", mensaje: "" });
      publicar();
    });
    peer.on("error", (error) => fallo(c, codigoError(error)));
    peer.on("close", () => fallo(c, "CERRADA"));

    c.temporizador = setTimeout(() => fallo(c, "TIEMPO_AGOTADO"), TIEMPO_PARA_CONECTAR_MS);
    sincronizarPistas(c);
    return c;
  }

  // Una conexión falló (error de ICE, se cerró sola o no conectó a tiempo): se rehace una vez.
  // Solo quien ofreció la rehace; el otro lado la cierra, le pide que reintente y espera la oferta nueva.
  function fallo(c: Conexion, codigo: string) {
    if (!activa || conexiones.get(c.socketId) !== c) return; // ya se manejó, o fue un cierre a propósito
    console.warn("[videollamada] Falló la conexión con un participante.", { socketId: c.socketId, codigo, intento: c.gen });
    destruir(c);

    const nombre = remotos.get(c.socketId)?.username ?? "esta persona";
    const usados = reintentos.get(c.socketId) ?? 0;
    if (usados >= MAXIMO_REINTENTOS) {
      cambiar(c.socketId, { conexion: "error", mensaje: `No pudimos conectar con ${nombre}.` });
      publicar();
      return;
    }
    reintentos.set(c.socketId, usados + 1);
    cambiar(c.socketId, { conexion: "reintentando", mensaje: `No pudimos conectar con ${nombre}. Reintentando…` });
    publicar();

    if (c.iniciador) {
      esperar(ESPERA_REINTENTO_MS, () => {
        if (activa && remotos.has(c.socketId) && !conexiones.has(c.socketId)) crearConexion(c.socketId, true, c.gen + 1);
      });
    } else {
      cliente.enviarSenal(roomId, c.socketId, { reintentar: true, gen: c.gen }).catch(() => undefined);
      esperar(TIEMPO_PARA_CONECTAR_MS, () => {
        if (!activa || conexiones.has(c.socketId) || !remotos.has(c.socketId)) return;
        cambiar(c.socketId, { conexion: "error", mensaje: `No pudimos conectar con ${nombre}.` });
        publicar();
      });
    }
  }

  // ---------- Personas de la videollamada ----------

  const otraPestanaDe = (uid: string, socketId: string) =>
    [...remotos.values()].some((r) => r.uid === uid && r.socketId !== socketId);

  function agregarPar(par: ParVideo, avisar: boolean) {
    if (avisar && !otraPestanaDe(par.uid, par.socketId)) interfaz.avisar(`${par.username} entró a la videollamada`, "entra");
    const anterior = remotos.get(par.socketId);
    remotos.set(par.socketId, {
      ...par,
      flujo: anterior?.flujo ?? null,
      flujoPantalla: anterior?.flujoPantalla ?? null,
      conexion: anterior?.conexion ?? "conectando",
      mensaje: anterior?.mensaje ?? "",
      orden: anterior?.orden ?? ++orden,
    });
  }

  function quitarPar(socketId: string) {
    const remoto = remotos.get(socketId);
    const c = conexiones.get(socketId);
    if (c) destruir(c);
    reintentos.delete(socketId);
    if (!remoto) return;
    remotos.delete(socketId);
    if (remoto.pantalla) interfaz.avisar(`${remoto.username} dejó de presentar`, "pantalla");
    if (!otraPestanaDe(remoto.uid, socketId)) interfaz.avisar(`${remoto.username} salió de la videollamada`, "sale");
    publicar();
  }

  // ---------- Entrar y salir ----------

  // Devuelve false si mientras se esperaba la respuesta ya se salió (desmontar, reconexión, sala eliminada).
  async function entrar(): Promise<boolean> {
    const miTurno = turno;
    Peer ??= (await import("../webrtc/simplePeer")).default;
    const { camara, microfono } = medios.current;
    const entrada = await cliente.entrarVideollamada(roomId, camara, microfono);
    if (miTurno !== turno) {
      cliente.salirVideollamada(roomId).catch(() => undefined);
      return false;
    }
    iceServers = entrada.iceServers;
    activa = true;
    estadoEnviado = { camara, microfono };
    // Yo entré: ofrezco a cada uno de los que ya estaban.
    for (const par of entrada.pares) {
      agregarPar(par, false);
      crearConexion(par.socketId, true, 1);
      if (par.pantalla) interfaz.avisar(`${par.username} está presentando su pantalla`, "anuncio");
    }
    publicar();
    // Volví tras una caída y sigo compartiendo: allá se perdió mi turno y hay que pedirlo otra vez.
    void pedirTurnoPantalla();
    return true;
  }

  // Cierra todo lo local. Con «avisarServidor» también emite «webrtc:salir» (no hace falta si la conexión con el
  // servidor ya se cayó o la sala se eliminó: allá ya nos sacaron). La pantalla compartida se conserva, por si se
  // vuelve a entrar; para soltarla está detenerPantalla.
  function terminar(avisarServidor: boolean) {
    if (avisarServidor && activa) cliente.salirVideollamada(roomId).catch(() => undefined);
    activa = false;
    turno += 1;
    if (compartida) compartida.aceptada = false;
    temporizadores.forEach(clearTimeout);
    temporizadores.clear();
    [...conexiones.values()].forEach(destruir);
    remotos.clear();
    reintentos.clear();
    publicar();
  }

  // ---------- Eventos del servidor ----------

  function alSenal(de: string, senal: Record<string, unknown>) {
    if (!activa) return;
    const { gen: genRecibida, reintentar, ...datos } = senal;
    const gen = typeof genRecibida === "number" ? genRecibida : 1;
    const c = conexiones.get(de);

    // El otro lado no pudo conectar y pide que yo (que ofrecí) rehaga la conexión.
    if (reintentar === true) {
      if (c && c.iniciador && c.gen === gen) fallo(c, "FALLO_DEL_OTRO_LADO");
      return;
    }
    if (c && gen < c.gen) return; // señal de una conexión anterior que llegó tarde

    try {
      if (c && gen === c.gen) {
        c.peer.signal(datos as SimplePeer.SignalData);
        return;
      }
      // Conexión nueva (o el reintento del otro lado): empieza siempre con una oferta.
      if (datos.type !== "offer") return;
      if (c) destruir(c);
      if (!remotos.has(de)) {
        // Normalmente «webrtc:par-entro» llega antes que su oferta; si no, se completa cuando llegue.
        agregarPar({ socketId: de, uid: de, username: "Participante", avatar: 0, camara: false, microfono: false, pantalla: false }, false);
      }
      crearConexion(de, false, gen).peer.signal(datos as SimplePeer.SignalData);
      publicar();
    } catch (error) {
      console.warn("[videollamada] No se pudo usar una señal recibida.", { socketId: de, codigo: codigoError(error) });
    }
  }

  // Cambió mi cámara o mi micrófono: se actualizan las conexiones y se avisa a los demás.
  function alCambiarMedios() {
    if (!activa) return;
    ajustarCamara();
    conexiones.forEach(sincronizarPistas);
    const { camara, microfono } = medios.current;
    if (camara === estadoEnviado.camara && microfono === estadoEnviado.microfono) return;
    estadoEnviado = { camara, microfono };
    cliente.enviarEstadoMedios(roomId, camara, microfono).catch(() => undefined);
  }

  const quitarOyentes = [
    cliente.alParEntro(({ roomId: sala, par }) => {
      if (sala !== roomId || !activa) return;
      agregarPar(par, true); // espero su oferta
      publicar();
    }),
    cliente.alSenal(({ roomId: sala, de, senal }) => {
      if (sala === roomId) alSenal(de, senal);
    }),
    cliente.alParSalio(({ roomId: sala, socketId }) => {
      if (sala === roomId) quitarPar(socketId);
    }),
    cliente.alEstadoMedios(({ roomId: sala, socketId, camara, microfono }) => {
      const remoto = remotos.get(socketId); // el eco de mi propio estado no está en «remotos»
      if (sala !== roomId || !remoto) return;
      // Un anuncio por cada cambio de verdad (US-13).
      if (remoto.microfono !== microfono) interfaz.avisar(`${remoto.username} ${microfono ? "encendió" : "apagó"} su micrófono`, "anuncio");
      if (remoto.camara !== camara) interfaz.avisar(`${remoto.username} ${camara ? "encendió" : "apagó"} su cámara`, "anuncio");
      cambiar(socketId, { camara, microfono });
      publicar();
    }),
    cliente.alEstadoPantalla(({ roomId: sala, socketId, compartiendo }) => {
      const remoto = remotos.get(socketId); // mi propio eco tampoco está en «remotos»
      if (sala !== roomId || !remoto || remoto.pantalla === compartiendo) return;
      cambiar(socketId, { pantalla: compartiendo });
      const c = conexiones.get(socketId);
      if (c && compartiendo) esperarIdPantalla(c);
      else if (c) {
        // Terminó: se olvida ese stream sin esperar la renegociación, para no confundirlo con la cámara.
        if (c.idPantalla !== null) c.recibidos.delete(c.idPantalla);
        c.idPantalla = null;
        c.sinAviso = false;
        repartir(c);
      }
      // Al empezar ya queda a la vista el aviso fijo «Juan está presentando su pantalla»: aquí solo se anuncia.
      interfaz.avisar(`${remoto.username} ${compartiendo ? "empezó a" : "dejó de"} presentar`, compartiendo ? "anuncio" : "pantalla");
      publicar();
    }),
  ];

  return {
    entrar,
    terminar,
    alCambiarMedios,
    compartirPantalla,
    detenerPantalla,
    avisar: interfaz.avisar,
    get activa() {
      return activa;
    },
    get compartiendo() {
      return compartida !== null;
    },
    soltar() {
      quitarOyentes.forEach((quitar) => quitar());
    },
  };
}

// roomId: sala actual. cliente: conexión de tiempo real, solo cuando ya se entró a la sala (null antes).
// medios: lo que devuelve useMediosPropios.
export function useVideollamada(roomId: string, cliente: ClienteSala | null, medios: MediosLlamada) {
  const [estado, setEstado] = useState<EstadoVideollamada>("esperando");
  const [error, setError] = useState("");
  const [remotos, setRemotos] = useState<ParRemoto[]>([]);
  const [avisos, setAvisos] = useState<AvisoPresencia[]>([]);
  const [pantalla, setPantalla] = useState<MediaStream | null>(null); // la que comparto yo
  const mediosRef = useRef(medios);
  mediosRef.current = medios;
  const sesion = useRef<ReturnType<typeof crearSesion> | null>(null);
  const contadorAvisos = useRef(0);
  const eligiendoPantalla = useRef(false); // el selector del navegador está abierto

  // Una sesión por sala y conexión. Al desmontar o cambiar: sale de la videollamada y cierra las conexiones.
  useEffect(() => {
    setEstado("esperando");
    setError("");
    setRemotos([]);
    if (!cliente || !roomId) return;

    const temporizadoresAvisos = new Set<ReturnType<typeof setTimeout>>();
    const actual = crearSesion(roomId, cliente, mediosRef, {
      publicar: setRemotos,
      compartir: setPantalla,
      avisar: (texto, tipo) => {
        // Ids negativos: estos avisos se muestran junto a los de presencia (que usan positivos) sin repetir la key.
        const aviso = { id: -++contadorAvisos.current, texto, tipo, momento: Date.now() };
        setAvisos((lista) => [...lista, aviso]);
        const temporizador = setTimeout(() => {
          temporizadoresAvisos.delete(temporizador);
          setAvisos((lista) => lista.filter((a) => a.id !== aviso.id));
        }, DURACION_AVISO_MS);
        temporizadoresAvisos.add(temporizador);
      },
    });
    sesion.current = actual;

    const quitar = [
      // El anfitrión eliminó la sala: el servidor ya nos sacó de la videollamada.
      cliente.alSalaEliminada(() => {
        actual.detenerPantalla();
        actual.terminar(false);
        setEstado("terminada");
      }),
      // Se cayó la conexión con el servidor: allá ya nos sacaron, y al volver tendremos otro socketId.
      cliente.alEstado((conexion) => {
        if (conexion === "conectado" || !actual.activa) return;
        actual.terminar(false);
        setEstado("reconectando");
      }),
      // Ya se volvió a entrar a la sala: se vuelve a entrar a la videollamada.
      cliente.alReunida((sala) => {
        if (sala !== roomId) return;
        actual.terminar(false);
        setEstado((anterior) => (anterior === "terminada" ? anterior : "esperando"));
      }),
    ];

    // Cerrar la pestaña: se avisa al servidor y se cierran las conexiones de una vez.
    // Si el navegador la guarda y la vuelve a mostrar (botón Atrás), se entra otra vez.
    const alCerrarPestana = () => {
      actual.detenerPantalla();
      actual.terminar(true);
    };
    const alVolverPestana = (evento: PageTransitionEvent) => {
      if (evento.persisted) setEstado((anterior) => (anterior === "terminada" ? anterior : "esperando"));
    };
    window.addEventListener("pagehide", alCerrarPestana);
    window.addEventListener("pageshow", alVolverPestana);

    return () => {
      window.removeEventListener("pagehide", alCerrarPestana);
      window.removeEventListener("pageshow", alVolverPestana);
      quitar.forEach((q) => q());
      actual.soltar();
      actual.detenerPantalla();
      actual.terminar(true);
      temporizadoresAvisos.forEach(clearTimeout);
      setAvisos([]);
      if (sesion.current === actual) sesion.current = null;
    };
  }, [roomId, cliente]);

  // Se entra cuando la persona ya resolvió los permisos (con cámara, solo micrófono o sin nada).
  const listos = permisosResueltos(medios.estado);
  useEffect(() => {
    const actual = sesion.current;
    if (!actual || !listos || estado !== "esperando") return;
    setEstado("entrando");
    // Sin cleanup que cancele: el propio cambio a «entrando» volvería a correr este efecto. La sesión sabe si la
    // respuesta llegó tarde (entrar devuelve false) y aquí se revisa que siga siendo la sesión actual.
    actual
      .entrar()
      .then((dentro) => {
        if (sesion.current !== actual) return;
        setEstado((anterior) => (dentro && anterior === "entrando" ? "dentro" : anterior));
      })
      .catch((e: unknown) => {
        if (sesion.current !== actual) return;
        actual.detenerPantalla(); // fuera de la videollamada no hay a quién mostrársela
        setError(e instanceof Error ? e.message : "No pudimos entrar a la videollamada. Puedes seguir usando el chat.");
        setEstado((anterior) => (anterior === "entrando" ? "rechazada" : anterior));
      });
  }, [listos, estado, cliente, roomId]);

  // Cámara o micrófono cambiaron (o se encendieron después de entrar sin ellos).
  useEffect(() => {
    sesion.current?.alCambiarMedios();
  }, [medios.flujo, medios.camara, medios.microfono, estado]);

  // Rehace toda la videollamada: sirve cuando una conexión quedó en error después de sus reintentos.
  // Si estoy compartiendo la pantalla, se conserva: al volver a entrar se pide el turno otra vez.
  const reconectar = useCallback(() => {
    if (!sesion.current?.activa) return;
    sesion.current.terminar(true);
    setEstado("esperando");
  }, []);

  // Abre el selector del navegador y, si la persona elige algo, lo comparte (US-14).
  const compartirPantalla = useCallback(async () => {
    const actual = sesion.current;
    if (!actual?.activa || actual.compartiendo || eligiendoPantalla.current) return;
    eligiendoPantalla.current = true;
    try {
      const flujo = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (sesion.current !== actual) {
        flujo.getTracks().forEach((pista) => pista.stop()); // salió de la sala con el selector abierto
        return;
      }
      await actual.compartirPantalla(flujo);
    } catch (e) {
      if (!esCancelacion(e) && sesion.current === actual) actual.avisar(mensajePantalla(e), "error");
    } finally {
      eligiendoPantalla.current = false;
    }
  }, []);

  const dejarPantalla = useCallback(() => sesion.current?.detenerPantalla(), []);

  const reintentar = useCallback(() => {
    setError("");
    setEstado((anterior) => (anterior === "rechazada" ? "esperando" : anterior));
  }, []);

  return { estado, error, remotos, avisos, pantalla, compartirPantalla, dejarPantalla, reintentar, reconectar };
}
