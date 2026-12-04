import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "../Avatar";
import { IndicadorVoz } from "./IndicadorVoz";
import type { ParRemoto } from "../../hooks/useVideollamada";
import type { Persona } from "../../tipos";

// Cámara y micrófono de quien usa la pantalla.
export interface MediosPropios {
  flujo: MediaStream | null;
  camara: boolean;
  microfono: boolean;
  encendiendo: boolean;
}

// Tu propio video: en espejo y sin sonido, para que no te escuches con eco.
function VideoPropio({ flujo }: { flujo: MediaStream }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = flujo;
  }, [flujo]);
  return <video ref={video} aria-hidden="true" autoPlay muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" />;
}

// Video de otra persona. Siempre sin sonido: el audio lo reproduce SonidoRemoto, aparte, para que también se oiga
// a quien no tiene casilla visible. object-contain para no recortar ni deformar la imagen.
function VideoRemoto({ flujo }: { flujo: MediaStream }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const elemento = video.current;
    if (!elemento) return;
    elemento.srcObject = flujo;
    void elemento.play().catch(() => undefined); // sin sonido el navegador no lo bloquea; si falla, autoPlay lo reintenta
  }, [flujo]);
  return <video ref={video} aria-hidden="true" autoPlay muted playsInline className="absolute inset-0 size-full bg-[#201b34] object-contain" />;
}

function Indicador({ children, texto, className }: { children: ReactNode; texto: string; className: string }) {
  return (
    <span title={texto} className={`grid size-7 place-items-center rounded-full text-white ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

const ICONO_MICROFONO_APAGADO = (
  <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.2 5.6M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18" />
);
const ICONO_CAMARA_APAGADA = (
  <path d="M10.6 7H13a2 2 0 0 1 2 2v2.4M15 11l6-3v8l-2.2-1.1M3 7h2M3 7v8a2 2 0 0 0 2 2h8a2 2 0 0 0 1.4-.6M3 3l18 18" />
);

const CLASE_NOMBRE =
  "absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] rounded-md border border-white/10 bg-[#201b34]/90 px-2 py-1 text-xs font-semibold text-white sm:bottom-3 sm:left-3 sm:px-3 sm:text-sm";

// Una persona puede tener la sala abierta en varias pestañas, y cada pestaña es un participante de video distinto.
// Como el mosaico muestra una casilla por persona, se elige la pestaña con cámara o, si ninguna tiene, la más reciente.
export function pestanaVisible(remotos: ParRemoto[], uid: string): ParRemoto | undefined {
  const suyas = remotos.filter((r) => r.uid === uid).sort((a, b) => b.orden - a.orden);
  return suyas.find((r) => r.camara && r.flujo?.getVideoTracks().length) ?? suyas[0];
}

// Personas por página: 9 en computador (3 × 3) y 6 en pantallas angostas (2 × 3).
const ANCHA = "(min-width: 1024px)";
const POR_PAGINA = { ancha: 9, angosta: 6 };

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
// si su cámara está encendida, o su avatar si no. Quien usa la pantalla aparece primero.
export function MosaicoPersonas({
  personas,
  miUid,
  medios,
  remotos = [],
  enVideollamada = false,
  alReintentar,
}: {
  personas: Persona[];
  miUid: string;
  medios?: MediosPropios;
  remotos?: ParRemoto[];
  // true cuando yo ya estoy en la videollamada: solo así sé quién está solo en el chat.
  enVideollamada?: boolean;
  alReintentar?: () => void;
}) {
  const ordenadas = [...personas].sort((a, b) => Number(b.uid === miUid) - Number(a.uid === miUid));
  const cantidad = ordenadas.length;
  const ancha = usePantallaAncha();
  const porPagina = ancha ? POR_PAGINA.ancha : POR_PAGINA.angosta;
  const total = Math.max(1, Math.ceil(cantidad / porPagina));
  const [paginaElegida, setPagina] = useState(0);
  // Si salen personas y la página deja de existir, se muestra la última.
  const pagina = Math.min(paginaElegida, total - 1);
  const visibles = ordenadas.slice(pagina * porPagina, (pagina + 1) * porPagina);

  // Con varias páginas la forma de la cuadrícula es siempre la de una página llena: nada cambia de sitio.
  const enCuadricula = total > 1 ? porPagina : cantidad;
  const columnas = enCuadricula === 1 ? "grid-cols-1" : enCuadricula >= 5 && ancha ? "grid-cols-3" : "grid-cols-2";
  const filas = enCuadricula <= 2 ? "grid-rows-1" : enCuadricula <= 4 || (ancha && enCuadricula <= 6) ? "grid-rows-2" : "grid-rows-3";

  const tarjetaPersona = (persona: Persona) => {
    const esYo = persona.uid === miUid;
    const propios = esYo ? medios : undefined;
    const remoto = esYo ? undefined : pestanaVisible(remotos, persona.uid);
    const flujoRemoto = remoto?.camara && remoto.flujo?.getVideoTracks().length ? remoto.flujo : null;
    const conVideoPropio = Boolean(propios?.camara && propios.flujo);

    // Estado de cámara y micrófono: el mío lo sé; el de los demás llega por la videollamada. Si alguien está solo en
    // el chat (o la videollamada no está disponible) no se inventa nada.
    const estado = propios ?? (remoto ? { camara: remoto.camara, microfono: remoto.microfono } : undefined);
    const nombre = `${persona.username}${esYo ? " (tú)" : ""}`;
    const soloChat = !estado && enVideollamada;
    const detalle = estado ? detalleMedios(estado.camara, estado.microfono) : soloChat ? ["solo en el chat"] : [];
    const problema = remoto && remoto.conexion !== "conectado" ? (remoto.mensaje || "Conectando…") : "";

    const etiquetaAccesible = [
      `Video de ${nombre}`,
      estado ? `cámara ${estado.camara ? "encendida" : "apagada"}` : soloChat && "no está en la videollamada",
      estado && `micrófono ${estado.microfono ? "encendido" : "apagado"}`,
      problema,
    ]
      .filter(Boolean)
      .join(", ");

    const etiqueta = (
      <span className="min-w-0 truncate">
        {nombre}
        {detalle.length > 0 && <span className="font-normal opacity-90"> · {detalle.join(" · ")}</span>}
      </span>
    );

    return (
      <li
        key={persona.uid}
        aria-label={etiquetaAccesible}
        className={`relative grid h-full min-h-0 w-full place-items-center justify-self-center overflow-hidden rounded-xl border bg-principal-suave ${
          remoto?.conexion === "error" ? "border-error" : "border-borde"
        }`}
      >
        {conVideoPropio ? (
          <VideoPropio flujo={propios!.flujo!} />
        ) : flujoRemoto ? (
          <VideoRemoto flujo={flujoRemoto} />
        ) : (
          <Avatar nombre={persona.username} color={persona.avatar} className={enCuadricula >= 5 ? "size-10 text-sm lg:size-14 lg:text-xl" : "size-14 text-xl sm:size-16 sm:text-2xl"} />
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
            className={`absolute inset-x-2 top-2 mx-auto w-fit max-w-[calc(100%-1rem)] rounded-md px-2 py-1 text-center text-xs font-semibold sm:text-sm ${
              remoto?.conexion === "conectando" ? "bg-sala-tarjeta/90 text-suave" : "bg-error-fondo text-error"
            }`}
          >
            {problema}
          </span>
        )}

        {estado && !propios?.encendiendo && !problema && (
          <span className="absolute right-2 top-2 flex gap-1.5">
            {!estado.microfono && (
              <Indicador texto="Micrófono apagado" className="bg-[#dc2626]">
                {ICONO_MICROFONO_APAGADO}
              </Indicador>
            )}
            {!estado.camara && (
              <Indicador texto="Cámara apagada" className="bg-[#201b34]/80">
                {ICONO_CAMARA_APAGADA}
              </Indicador>
            )}
          </span>
        )}

        {propios?.microfono && propios.flujo ? (
          <IndicadorVoz flujo={propios.flujo} className={CLASE_NOMBRE}>
            {etiqueta}
          </IndicadorVoz>
        ) : (
          <span className={CLASE_NOMBRE}>{etiqueta}</span>
        )}
      </li>
    );
  };

  return (
    <>
      <ul aria-label="Personas en la sala" className={`grid h-full min-h-0 w-full gap-2 overflow-hidden p-1 sm:gap-3 sm:p-2 ${filas} ${columnas}`}>
        {cantidad === 0 ? (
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
