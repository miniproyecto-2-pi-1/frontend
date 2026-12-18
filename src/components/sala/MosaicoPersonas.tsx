import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar } from "../Avatar";
import { estadoPersona, pestanaVisible, type MediosPropios } from "./estadoPersona";
import { IconoMedio } from "./IconosMedios";
import { IndicadorVoz } from "./IndicadorVoz";
import type { ReaccionVisible } from "../../hooks/useParticipacion";
import type { ParRemoto } from "../../hooks/useVideollamada";
import type { Persona } from "../../tipos";

// Video de una casilla. Siempre sin sonido: el de los demás lo reproduce SonidoRemoto, aparte, para que también se
// oiga a quien no tiene casilla visible, y el propio no debe sonar (eco).
//   - Tu cámara va en espejo, como en un espejo de verdad. Una pantalla compartida nunca: su texto quedaría al revés.
//   - Las cámaras llenan la casilla (object-cover), sin franjas. La pantalla se ve completa (object-contain).
function Video({ flujo, clase }: { flujo: MediaStream; clase: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const elemento = video.current;
    if (!elemento) return;
    elemento.srcObject = flujo;
    void elemento.play().catch(() => undefined); // sin sonido el navegador no lo bloquea; si falla, autoPlay lo reintenta
  }, [flujo]);
  return <video ref={video} aria-hidden="true" autoPlay muted playsInline className={`absolute inset-0 size-full bg-[#201b34] ${clase}`} />;
}

const CLASE_PROPIO = "-scale-x-100 object-cover";
const CLASE_REMOTO = "object-cover";
const CLASE_PANTALLA = "object-contain";

function Indicador({ children, texto, className }: { children: ReactNode; texto: string; className: string }) {
  return (
    <span title={texto} className={`grid size-7 place-items-center rounded-full text-white ${className}`}>
      {children}
    </span>
  );
}

// Botones sobre una casilla (fijar y pantalla completa), abajo a la derecha.
function BotonCasilla({ texto, activo, ruta, alPulsar }: { texto: string; activo: boolean; ruta: string; alPulsar: (boton: HTMLButtonElement) => void }) {
  return (
    <button
      type="button"
      aria-label={texto}
      aria-pressed={activo}
      title={texto}
      onClick={(e) => alPulsar(e.currentTarget)}
      className={`grid size-7 place-items-center rounded-md border border-white/10 text-white hover:bg-principal ${activo ? "bg-principal" : "bg-[#201b34]/90"}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={ruta} />
      </svg>
    </button>
  );
}

// iPhone solo permite la pantalla completa en el propio <video>.
type VideoIphone = HTMLVideoElement & { webkitEnterFullscreen?: () => void };
const PUEDE_PANTALLA_COMPLETA = document.fullscreenEnabled || "webkitEnterFullscreen" in HTMLVideoElement.prototype;

function alternarPantallaCompleta(casilla: HTMLElement | null) {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  else if (document.fullscreenEnabled) void casilla?.requestFullscreen().catch(() => undefined);
  else (casilla?.querySelector("video") as VideoIphone | null)?.webkitEnterFullscreen?.();
}

function useEnPantallaCompleta() {
  const [activa, setActiva] = useState(false);
  useEffect(() => {
    const alCambiar = () => setActiva(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", alCambiar);
    return () => document.removeEventListener("fullscreenchange", alCambiar);
  }, []);
  return activa;
}

const CLASE_NOMBRE =
  "absolute bottom-2 left-2 flex rounded-md border border-white/10 bg-[#201b34]/90 px-2 py-1 text-xs font-semibold text-white sm:bottom-3 sm:left-3 sm:px-3 sm:text-sm";

// Personas por página: 9 en computador (3 × 3) y 6 en pantallas angostas (2 × 3).
const ANCHA = "(min-width: 1024px)";
const POR_PAGINA = { ancha: 9, angosta: 6 };
// Cuando alguien presenta o está fijado, su casilla se ve en todas las páginas y las flechas pasan a los demás.
const POR_PAGINA_DESTACADA = { ancha: 4, angosta: 3 };
// Fila de los demás bajo la destacada: cada casilla ocupa 2 columnas, así una fila incompleta queda centrada.
const INICIO_FILA = {
  ancha: ["", "col-start-4", "col-start-3", "col-start-2", "col-start-1"],
  angosta: ["", "col-start-3", "col-start-2", "col-start-1"],
};

function usePantallaAncha() {
  const [ancha, setAncha] = useState(() => window.matchMedia(ANCHA).matches);
  useEffect(() => {
    const consulta = window.matchMedia(ANCHA);
    const alCambiar = () => setAncha(consulta.matches);
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, []);
  return ancha;
}

// Flechas de página. Van flotando en el espacio libre bajo la cuadrícula, para que ella no se mueva:
// horizontales en computador y verticales en celular, abajo a la derecha.
function Flechas({ pagina, total, alCambiar }: { pagina: number; total: number; alCambiar: (pagina: number) => void }) {
  const boton = (texto: string, destino: number, ruta: string) => {
    const disponible = destino >= 0 && destino < total;
    return (
      // aria-disabled en vez de disabled: así el foco del teclado no se pierde al llegar al final.
      <button
        type="button"
        aria-label={texto}
        aria-disabled={!disponible}
        onClick={() => disponible && alCambiar(destino)}
        className={`grid size-8 place-items-center rounded-[10px] bg-principal-suave text-enlace lg:size-9 ${disponible ? "hover:bg-principal hover:text-white" : "cursor-default opacity-40"}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 rotate-90 lg:rotate-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d={ruta} />
        </svg>
      </button>
    );
  };

  return (
    <nav aria-label="Páginas de participantes" className="absolute bottom-1.5 right-2 z-10 flex flex-col items-center gap-0.5 lg:bottom-6 lg:right-1.5 lg:flex-row lg:gap-1 xl:right-4 xl:gap-2">
      {boton("Página anterior", pagina - 1, "M19 12H5M12 19l-7-7 7-7")}
      <span role="status" className="text-xs font-bold leading-4 text-suave">
        <span aria-hidden="true">
          {pagina + 1}/{total}
        </span>
        <span className="sr-only">
          Página {pagina + 1} de {total}
        </span>
      </span>
      {boton("Página siguiente", pagina + 1, "M5 12h14M12 5l7 7-7 7")}
    </nav>
  );
}

// Texto del estado, como en el prototipo: «Ana · cámara apagada · sin micrófono».
function detalleMedios(camara: boolean, microfono: boolean): string[] {
  return [!camara && "cámara apagada", !microfono && "sin micrófono"].filter((t): t is string => Boolean(t));
}

// Mosaico con una casilla por persona conectada, como en el prototipo. Cada casilla muestra el video de esa persona
// si su cámara está encendida, o su avatar si no. Primero, y más grande, va la persona que fijaste o quien presenta su
// pantalla (US-14); luego tú.
// Separación horizontal (en vw, de -24 a 24) respecto al centro, fija por persona: así dos reacciones seguidas de gente distinta no se tapan.
function desvioDe(uid: string): number {
  let n = 0;
  for (const c of uid) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return ((n % 9) - 4) * 6;
}

export function MosaicoPersonas({
  personas,
  miUid,
  medios,
  remotos = [],
  enVideollamada = false,
  alReintentar,
  fijado = null,
  alFijar,
  volumenes = {},
  manos = [],
  reacciones = [],
}: {
  personas: Persona[];
  miUid: string;
  medios?: MediosPropios;
  remotos?: ParRemoto[];
  // true cuando yo ya estoy en la videollamada: solo así sé quién está solo en el chat.
  enVideollamada?: boolean;
  alReintentar?: () => void;
  fijado?: string | null; // uid de la persona que elegí ver en grande
  alFijar?: (uid: string | null) => void;
  volumenes?: Record<string, number>; // para recordar a quién silencié solo para mí
  manos?: string[]; // uids con la mano levantada, en orden de llegada
  reacciones?: ReaccionVisible[];
}) {
  // Si yo no presento, puede ser otra pestaña mía: también está en «remotos».
  const uidPresenta = medios?.pantalla ? miUid : remotos.find((r) => r.pantalla)?.uid;
  const presenta = personas.find((p) => p.uid === uidPresenta);
  // Lo que yo fijo gana sobre la presentación; en ese caso, quien presenta va primero entre los demás.
  const destacada = personas.find((p) => p.uid === fijado) ?? presenta;
  const prioridad = (p: Persona) => (p === presenta ? 2 : p.uid === miUid ? 1 : 0);
  const ordenadas = personas.filter((p) => p !== destacada).sort((a, b) => prioridad(b) - prioridad(a));
  const enCompleta = useEnPantallaCompleta();
  const cantidad = ordenadas.length;
  const ancha = usePantallaAncha();
  const porPagina = (destacada ? POR_PAGINA_DESTACADA : POR_PAGINA)[ancha ? "ancha" : "angosta"];
  const total = Math.max(1, Math.ceil(cantidad / porPagina));
  const [paginaElegida, setPagina] = useState(0);
  // Si salen personas y la página deja de existir, se muestra la última.
  const pagina = Math.min(paginaElegida, total - 1);
  const enPagina = ordenadas.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const visibles = destacada ? [destacada, ...enPagina] : enPagina;

  // Con varias páginas la forma de la cuadrícula es siempre la de una página llena: nada cambia de sitio.
  const enCuadricula = total > 1 ? porPagina : cantidad;
  let columnas = enCuadricula === 1 ? "grid-cols-1" : enCuadricula >= 5 && ancha ? "grid-cols-3" : "grid-cols-2";
  let filas = enCuadricula <= 2 ? "grid-rows-1" : enCuadricula <= 4 || (ancha && enCuadricula <= 6) ? "grid-rows-2" : "grid-rows-3";

  let claseDestacada = "";
  // Con tres personas, la tercera va centrada abajo, como en el prototipo.
  let claseOtras = enCuadricula === 3 ? "[&:nth-child(3)]:col-span-2 [&:nth-child(3)]:w-[calc(50%-0.25rem)] sm:[&:nth-child(3)]:w-[calc(50%-0.375rem)]" : "";
  if (destacada) {
    claseOtras = "";
    if (enCuadricula === 0) {
      [columnas, filas] = ["grid-cols-1", "grid-rows-1"];
    } else {
      // La destacada va arriba, a todo el ancho, y los demás en una fila debajo (Figma D19 y M09).
      columnas = ancha ? "grid-cols-8" : "grid-cols-6";
      filas = ancha ? "grid-rows-[minmax(0,3fr)_minmax(0,1fr)]" : "grid-rows-[minmax(0,2fr)_minmax(0,1fr)]";
      claseDestacada = "col-span-full";
      claseOtras = "col-span-2";
    }
  }
  const inicioFila = destacada && total === 1 ? INICIO_FILA[ancha ? "ancha" : "angosta"][enCuadricula] : "";

  const tarjetaPersona = (persona: Persona) => {
    const esYo = persona.uid === miUid;
    const propios = esYo ? medios : undefined;
    const remoto = esYo ? undefined : pestanaVisible(remotos, persona.uid);
    const presentando = persona === presenta;
    const esDestacada = persona === destacada;
    // Pantalla compartida: la mía, la de esa persona o la de otra pestaña mía.
    const pantalla = presentando ? ((esYo && propios?.pantalla) || remotos.find((r) => r.uid === persona.uid && r.pantalla)?.flujoPantalla) : null;
    const flujoPantalla = pantalla?.getVideoTracks().length ? pantalla : null;
    const flujoRemoto = remoto?.camara && remoto.flujo?.getVideoTracks().length ? remoto.flujo : null;
    const conVideoPropio = Boolean(propios?.camara && propios.flujo);
    const flujoCamara = conVideoPropio ? propios!.flujo : flujoRemoto;
    // Quien presenta se sigue viendo, en pequeño, sobre su pantalla. Solo en grande: en una casilla chica la taparía.
    const conMiniatura = Boolean(esDestacada && flujoPantalla && flujoCamara);

    // Si alguien está solo en el chat (o la videollamada no está disponible) no se inventa nada.
    const { medios: estado, soloChat } = estadoPersona(persona, { miUid, medios, remotos, enVideollamada });
    const nombre = `${persona.username}${esYo ? " (tú)" : ""}`;
    const turnoMano = manos.indexOf(persona.uid) + 1; // 0 si no la tiene levantada
    const reaccion = reacciones.find((r) => r.uid === persona.uid);
    const silenciadaParaMi = !esYo && volumenes[persona.uid] === 0;
    const medidos = estado ? detalleMedios(estado.camara, estado.microfono) : soloChat ? ["solo en el chat"] : [];
    const detalle = silenciadaParaMi ? [...medidos, "silenciado para ti"] : medidos;
    const problema = remoto && remoto.conexion !== "conectado" ? (remoto.mensaje || "Conectando…") : "";

    const etiquetaAccesible = [
      `Video de ${nombre}`,
      presentando && "presentando su pantalla",
      estado ? `cámara ${estado.camara ? "encendida" : "apagada"}` : soloChat && "no está en la videollamada",
      estado && `micrófono ${estado.microfono ? "encendido" : "apagado"}`,
      silenciadaParaMi && "silenciado para ti",
      turnoMano > 0 && `mano levantada, turno ${turnoMano}`,
      problema,
    ]
      .filter(Boolean)
      .join(", ");

    const etiqueta = (
      // En una casilla angosta solo cabe el nombre: el estado ya está en los íconos de arriba y en el nombre accesible.
      <span title={nombre} className="min-w-0 truncate">
        {nombre}
        {detalle.length > 0 && <span className="hidden font-normal opacity-90 @min-[200px]:inline"> · {detalle.join(" · ")}</span>}
      </span>
    );

    // Voz de esa persona (o la mía), para marcar quién está hablando.
    const flujoVoz = esYo ? (propios?.microfono ? propios.flujo : null) : remoto?.microfono && remoto.flujo?.getAudioTracks().length ? remoto.flujo : null;
    const puedeFijar = !esYo && alFijar !== undefined && personas.length > 1;
    const puedeAmpliar = esDestacada && PUEDE_PANTALLA_COMPLETA && Boolean(flujoPantalla || conVideoPropio || flujoRemoto);
    const botones = remoto?.conexion === "error" ? 0 : Number(puedeFijar) + Number(puedeAmpliar);
    // Con la miniatura en la esquina, los botones van encima de ella y el nombre solo debe esquivar la miniatura.
    const claseNombre = `${CLASE_NOMBRE} ${conMiniatura ? "max-w-[calc(100%-7.5rem)] sm:max-w-[calc(100%-8.25rem)] lg:max-w-[calc(100%-12.25rem)]" : ["max-w-[calc(100%-1rem)]", "max-w-[calc(100%-3.25rem)]", "max-w-[calc(100%-5.25rem)]"][botones]} @max-[130px]:max-w-[calc(100%-1rem)]`;

    return (
      <li
        key={persona.uid}
        aria-label={etiquetaAccesible}
        className={`@container relative grid h-full min-h-0 w-full place-items-center justify-self-center overflow-hidden rounded-xl bg-principal-suave ${
          remoto?.conexion === "error" ? "border border-error" : presentando ? "border-2 border-principal" : "border border-borde"
        } ${esDestacada ? claseDestacada : claseOtras} ${persona === enPagina[0] ? inicioFila : ""}`}
      >
        {flujoPantalla ? (
          <Video flujo={flujoPantalla} clase={CLASE_PANTALLA} />
        ) : flujoCamara ? (
          <Video flujo={flujoCamara} clase={conVideoPropio ? CLASE_PROPIO : CLASE_REMOTO} />
        ) : (
          <Avatar nombre={persona.username} color={persona.avatar} className={enCuadricula >= 5 ? "size-10 text-sm lg:size-14 lg:text-xl" : "size-14 text-xl sm:size-16 sm:text-2xl"} />
        )}

        {/* Cámara de quien presenta. Es decorativa: el nombre accesible de la casilla ya dice «cámara encendida». */}
        {conMiniatura && flujoCamara && (
          <span
            aria-hidden="true"
            data-miniatura-camara
            className="absolute bottom-2 right-2 z-[1] h-[54px] w-[96px] overflow-hidden rounded-[12px] border border-white/20 sm:bottom-3 sm:right-3 lg:h-[90px] lg:w-[160px]"
          >
            <Video flujo={flujoCamara} clase={conVideoPropio ? CLASE_PROPIO : CLASE_REMOTO} />
          </span>
        )}

        {/* La reacción cruza la pantalla hasta el centro y se desvanece; el lector de pantalla la anuncia desde AvisosSala. */}
        {reaccion && (
          <span
            key={reaccion.id}
            aria-hidden="true"
            className="reaccion pointer-events-none z-40 flex flex-col items-center text-6xl sm:text-7xl"
            style={{ "--desvio": `${desvioDe(persona.uid)}vw` } as CSSProperties}
          >
            {reaccion.emoji}
            <span className="mt-1 rounded-full bg-sala-tarjeta px-2.5 py-0.5 text-xs font-bold text-texto shadow">{persona.uid === miUid ? "Tú" : persona.username}</span>
          </span>
        )}

        {turnoMano > 0 && (
          <span
            aria-hidden="true"
            title="Mano levantada"
            className={`absolute left-2 z-[1] flex items-center gap-1 rounded-md bg-[#fde68a] px-1.5 py-0.5 text-sm font-bold text-[#2b2833] sm:left-3 ${presentando || problema ? "top-10 sm:top-12" : "top-2 sm:top-3"}`}
          >
            ✋ {turnoMano}
          </span>
        )}

        {presentando && (
          <span className="absolute left-2 top-2 z-[1] flex items-center gap-1.5 rounded-md bg-principal px-2 py-1 text-xs font-bold text-white sm:left-3 sm:top-3">
            <IconoMedio tipo="pantalla" className="size-3.5" />
            Presentando
          </span>
        )}

        {propios?.encendiendo && <span className="absolute inset-x-2 top-2 text-center text-sm font-semibold">Encendiendo tu cámara…</span>}

        {/* Conexión con esa persona: conectando, reintentando o error. Lo anuncia la etiqueta de la casilla. */}
        {remoto?.conexion === "error" && (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-error-fondo p-2 text-center text-xs font-semibold text-error sm:text-sm">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3 2 21h20L12 3ZM12 10v5M12 18h.01" />
            </svg>
            <span>No pudimos mostrar el video de {persona.username}</span>
            <span className="hidden font-normal text-texto lg:block">Revisa tu internet e inténtalo de nuevo.</span>
            <button type="button" onClick={alReintentar} className="min-h-8 rounded-xl bg-sala-tarjeta px-3 font-bold text-enlace">
              Reintentar
            </button>
          </span>
        )}
        {problema && remoto?.conexion !== "error" && (
          <span
            aria-hidden="true"
            className={`absolute left-2 w-fit max-w-[calc(100%-5.5rem)] rounded-md px-2 py-1 text-xs font-semibold sm:text-sm ${presentando ? "top-10 sm:top-12" : "top-2"} ${
              remoto?.conexion === "conectando" ? "bg-sala-tarjeta/90 text-suave" : "bg-error-fondo text-error"
            }`}
          >
            {problema}
          </span>
        )}

        {/* Se ven desde el primer momento, aunque el video todavía se esté conectando (US-13). */}
        {estado && !propios?.encendiendo && remoto?.conexion !== "error" && (
          <span className="absolute right-2 top-2 flex gap-1.5">
            {!estado.microfono && (
              <Indicador texto="Micrófono apagado" className="bg-[#dc2626]">
                <IconoMedio tipo="microfonoApagado" />
              </Indicador>
            )}
            {!estado.camara && (
              <Indicador texto="Cámara apagada" className="bg-[#201b34]/80">
                <IconoMedio tipo="camaraApagada" />
              </Indicador>
            )}
          </span>
        )}

        {flujoVoz ? (
          <IndicadorVoz flujo={flujoVoz} className={claseNombre}>
            {etiqueta}
          </IndicadorVoz>
        ) : (
          <span className={claseNombre}>{etiqueta}</span>
        )}

        {botones > 0 && (
          // En una casilla muy angosta el sitio es para el nombre; se puede fijar a esa persona al volver a la cuadrícula.
          <span
            className={`absolute right-2 z-[2] flex gap-1 @max-[130px]:hidden sm:right-3 ${
              conMiniatura ? "bottom-[68px] sm:bottom-[72px] lg:bottom-[108px]" : "bottom-2 sm:bottom-3"
            }`}
          >
            {puedeFijar && (
              <BotonCasilla
                texto={`Fijar a ${persona.username} en grande`}
                activo={fijado === persona.uid}
                ruta="M9 4h6l-1 7 4 3v2H6v-2l4-3ZM12 16v5"
                alPulsar={(boton) => {
                  alFijar(fijado === persona.uid ? null : persona.uid);
                  // La casilla cambia de lugar y el navegador le quitaría el foco.
                  requestAnimationFrame(() => boton.isConnected && boton.focus());
                }}
              />
            )}
            {puedeAmpliar && (
              <BotonCasilla
                texto={`Ver a ${persona.username} en pantalla completa`}
                activo={enCompleta}
                ruta={enCompleta ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"}
                alPulsar={(boton) => alternarPantallaCompleta(boton.closest("li"))}
              />
            )}
          </span>
        )}
      </li>
    );
  };

  return (
    <>
      <ul aria-label="Personas en la sala" className={`grid h-full min-h-0 w-full gap-2 overflow-hidden p-1 sm:gap-3 sm:p-2 ${filas} ${columnas}`}>
        {visibles.length === 0 ? (
          <li className="grid min-h-40 place-items-center rounded-xl border border-borde bg-principal-suave p-4 text-center text-sm text-suave">
            Aún no hay nadie más en la sala.
          </li>
        ) : (
          visibles.map(tarjetaPersona)
        )}
      </ul>
      {total > 1 && <Flechas pagina={pagina} total={total} alCambiar={setPagina} />}
    </>
  );
}
