import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "../Avatar";
import { estadoPersona, type EstadoPersona, type MediosPropios } from "./estadoPersona";
import { IconoMedio } from "./IconosMedios";
import { OpcionesPersona } from "./OpcionesPersona";
import type { ParRemoto } from "../../hooks/useVideollamada";
import type { Persona } from "../../tipos";

const ANCHO_MENU = 208; // px; el menú de opciones es angosto a propósito

// Ícono de la lista. El estado también está escrito bajo el nombre, así que el dibujo no se lee dos veces.
function Estado({ tipo, texto, className }: { tipo: Parameters<typeof IconoMedio>[0]["tipo"]; texto: string; className: string }) {
  return (
    <span aria-hidden="true" title={texto} className={`grid size-7 place-items-center rounded-full ${className}`}>
      <IconoMedio tipo={tipo} />
    </span>
  );
}

// Personas que están en la sala ahora, con un buscador por nombre. Tú apareces primero.
// Tipo de usuario de cada persona. Si se conoce al anfitrión, es Anfitrión o Invitado según su uid. Si todavía no se conoce
// (la API aún no manda anfitrionUid), cada quien sabe su propio tipo y, si tú eres el anfitrión, las demás personas son invitadas.
type Rol = "Anfitrión" | "Invitado" | null;

export function ListaPersonas({
  personas,
  miUid,
  anfitrionUid,
  soyAnfitrion,
  medios,
  remotos = [],
  enVideollamada = false,
  volumenes = {},
  alCambiarVolumen,
  manos = [],
  accionesDe,
  encabezado,
  pie,
}: {
  personas: Persona[];
  miUid: string;
  anfitrionUid?: string;
  soyAnfitrion: boolean;
  // Estado de cámara, micrófono y pantalla (US-13). «medios» es el mío, y solo cuenta si estoy en la videollamada.
  medios?: MediosPropios;
  remotos?: ParRemoto[];
  enVideollamada?: boolean;
  volumenes?: Record<string, number>; // por uid, de 0 a 1
  alCambiarVolumen?: (uid: string, volumen: number) => void;
  manos?: string[]; // uids con la mano levantada, en orden de llegada
  // Lo que el anfitrión puede hacer con esa persona; null si yo no soy el anfitrión.
  accionesDe?: (persona: Persona, estado: EstadoPersona) => ReactNode;
  encabezado?: ReactNode; // va arriba de la lista y se desplaza con ella
  pie?: ReactNode; // va al final de la lista (por ejemplo, el aviso de invitar a alguien)
}) {
  const rolDe = (uid: string): Rol => {
    if (anfitrionUid) return uid === anfitrionUid ? "Anfitrión" : "Invitado";
    if (uid === miUid) return soyAnfitrion ? "Anfitrión" : "Invitado";
    return soyAnfitrion ? "Invitado" : null;
  };
  const [busqueda, setBusqueda] = useState("");
  const [abierta, setAbierta] = useState<string | null>(null); // uid de la persona con las opciones a la vista
  // Dónde se dibuja el menú de opciones (fijo en la pantalla, al lado del botón ⋮, para que la lista no lo corte).
  const [posicion, setPosicion] = useState<{ top: number; left: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const botonAbierto = useRef<HTMLElement | null>(null);
  const idBusqueda = useId();

  const texto = busqueda.trim().toLowerCase();
  // Primero tú, luego quienes tienen la mano levantada (en su orden) y después los demás.
  const turno = (uid: string) => (uid === miUid ? -1 : manos.includes(uid) ? manos.indexOf(uid) : manos.length);
  const visibles = [...personas]
    .sort((a, b) => turno(a.uid) - turno(b.uid))
    .filter((p) => p.username.toLowerCase().includes(texto))
    .map((p) => {
      const estado = estadoPersona(p, { miUid, medios, remotos, enVideollamada });
      return { ...p, estado, acciones: p.uid === miUid ? null : accionesDe?.(p, estado) };
    });

  // Abre o cierra el menú de una persona: pequeño, al lado izquierdo de su botón ⋮ (el panel está pegado al borde derecho).
  const zona = useRef<HTMLDivElement>(null);
  function alternarOpciones(uid: string, boton: HTMLElement) {
    if (abierta === uid) return setAbierta(null);
    const r = boton.getBoundingClientRect();
    botonAbierto.current = boton;
    setPosicion({ top: r.top, left: Math.max(8, r.left - ANCHO_MENU - 6) });
    setAbierta(uid);
  }

  // Ya dibujado, se sube si se saldría por abajo de la pantalla.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!abierta || !menu || !posicion) return;
    const maxTop = window.innerHeight - menu.offsetHeight - 8;
    if (posicion.top > maxTop) setPosicion({ ...posicion, top: Math.max(8, maxTop) });
  }, [abierta, posicion]);

  // Se cierra con Esc (el foco vuelve al botón), con un clic afuera, al desplazar la lista o al cambiar el tamaño.
  useEffect(() => {
    if (!abierta) return;
    const cerrar = () => setAbierta(null);
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbierta(null);
      botonAbierto.current?.focus();
    };
    const alPulsar = (e: PointerEvent) => {
      const objetivo = e.target as Node;
      if (menuRef.current?.contains(objetivo) || botonAbierto.current?.contains(objetivo)) return;
      setAbierta(null);
    };
    const lista = zona.current;
    document.addEventListener("keydown", alTeclear);
    document.addEventListener("pointerdown", alPulsar);
    window.addEventListener("resize", cerrar);
    lista?.addEventListener("scroll", cerrar);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      document.removeEventListener("pointerdown", alPulsar);
      window.removeEventListener("resize", cerrar);
      lista?.removeEventListener("scroll", cerrar);
    };
  }, [abierta]);

  // «Tú · Presentando su pantalla · Cámara encendida · Micrófono apagado», o «Solo en el chat».
  const textoEstado = ({ uid, estado }: (typeof visibles)[number]) =>
    [
      uid === miUid && "Tú",
      volumenes[uid] === 0 && estado.medios && "Silenciado para ti",
      estado.presentando && (uid === miUid ? "Presentando tu pantalla" : "Presentando su pantalla"),
      estado.medios && `Cámara ${estado.medios.camara ? "encendida" : "apagada"}`,
      estado.medios && `Micrófono ${estado.medios.microfono ? "encendido" : "apagado"}`,
      !estado.medios && (estado.soloChat ? "Solo en el chat" : "En línea"),
    ]
      .filter(Boolean)
      .join(" · ");

  const puedeAbrir = (p: (typeof visibles)[number]) =>
    p.uid !== miUid && (Boolean(p.acciones) || (alCambiarVolumen !== undefined && p.estado.medios !== undefined));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label htmlFor={idBusqueda} className="sr-only">
        Buscar participante
      </label>
      <div className="flex shrink-0 items-center gap-2 rounded-xl bg-sala-campo px-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-enlace">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-suave">
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          id={idBusqueda}
          type="search"
          autoComplete="off"
          placeholder="Buscar participante"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="campo-envuelto min-h-10 min-w-0 flex-1 bg-transparent text-sm text-texto placeholder:text-suave"
        />
      </div>

      <div ref={zona} className="barra-fina mt-3 min-h-0 flex-1 overflow-y-auto pr-1 lg:overscroll-contain">
      {encabezado}
      <h2 className="mb-1 mt-1 px-2 text-xs font-bold uppercase tracking-wider text-suave">En línea · {visibles.length}</h2>

      <ul aria-label="Personas en línea" className="space-y-0.5">
        {visibles.map((p) => (
          <li key={p.uid}>
          <div className={`flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 ${p.uid === miUid ? "bg-sala-campo" : ""}`}>
            <span className="relative shrink-0">
              <Avatar nombre={p.username} color={p.avatar} tam={40} />
              <span aria-hidden="true" className="absolute -bottom-px -right-px size-3 rounded-full border-[2.5px] border-sala-tarjeta bg-exito" />
            </span>
            <span className="min-w-0 flex-1">
              {/* Si no caben juntos, la etiqueta baja a otra línea en vez de cortar el nombre. */}
              <span className="flex flex-wrap items-center gap-x-2">
                <span className="max-w-full truncate font-bold">{p.username}</span>
                {rolDe(p.uid) && (
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      rolDe(p.uid) === "Anfitrión" ? "bg-principal-suave text-enlace" : "bg-sala-campo text-suave"
                    }`}
                  >
                    {rolDe(p.uid)}
                  </span>
                )}
              </span>
              <span className="block text-xs leading-snug text-suave">{textoEstado(p)}</span>
            </span>
            {manos.includes(p.uid) && (
              <span title="Mano levantada" className="shrink-0 rounded-md bg-[#fde68a] px-1.5 py-0.5 text-xs font-bold text-[#2b2833]">
                <span aria-hidden="true">✋ {manos.indexOf(p.uid) + 1}</span>
                <span className="sr-only">Mano levantada, turno {manos.indexOf(p.uid) + 1}.</span>
              </span>
            )}
            {p.estado.medios && (
              <span className="flex shrink-0 gap-1">
                {p.estado.presentando && <Estado tipo="pantalla" texto="Presentando" className="bg-principal text-white" />}
                <Estado
                  tipo={p.estado.medios.camara ? "camara" : "camaraApagada"}
                  texto={p.estado.medios.camara ? "Cámara encendida" : "Cámara apagada"}
                  className={p.estado.medios.camara ? "text-suave" : "bg-error-fondo text-error"}
                />
                <Estado
                  tipo={p.estado.medios.microfono ? "microfono" : "microfonoApagado"}
                  texto={p.estado.medios.microfono ? "Micrófono encendido" : "Micrófono apagado"}
                  className={p.estado.medios.microfono ? "text-suave" : "bg-error-fondo text-error"}
                />
              </span>
            )}
            {puedeAbrir(p) && (
              <button
                type="button"
                aria-label={`Opciones de ${p.username}`}
                title={`Opciones de ${p.username}`}
                aria-expanded={abierta === p.uid}
                aria-controls={`${idBusqueda}-${p.uid}`}
                onClick={(e) => alternarOpciones(p.uid, e.currentTarget)}
                className={`-ml-2 grid size-8 shrink-0 place-items-center rounded-lg text-enlace hover:bg-principal-suave ${abierta === p.uid ? "bg-principal-suave" : ""}`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]" fill="currentColor">
                  <circle cx="12" cy="5" r="1.7" />
                  <circle cx="12" cy="12" r="1.7" />
                  <circle cx="12" cy="19" r="1.7" />
                </svg>
              </button>
            )}
          </div>
          {puedeAbrir(p) && (
            <div
              id={`${idBusqueda}-${p.uid}`}
              ref={abierta === p.uid ? menuRef : undefined}
              role="group"
              aria-label={`Opciones de ${p.username}`}
              hidden={abierta !== p.uid}
              // Tras elegir una acción el menú se cierra (el control de volumen no es un botón, así que no lo cierra).
              onClick={(e) => {
                const boton = (e.target as Element).closest("button");
                if (boton && boton.getAttribute("aria-pressed") === null) setAbierta(null);
              }}
              style={abierta === p.uid && posicion ? { top: posicion.top, left: posicion.left, width: ANCHO_MENU } : undefined}
              className="fixed z-40 rounded-xl bg-sala-tarjeta p-2 shadow-[0_10px_34px_rgba(80,50,160,0.3)] ring-1 ring-borde"
            >
              <OpcionesPersona
                nombre={p.username}
                volumen={p.estado.medios ? (volumenes[p.uid] ?? 1) : null}
                alCambiarVolumen={(volumen) => alCambiarVolumen?.(p.uid, volumen)}
              >
                {p.acciones}
              </OpcionesPersona>
            </div>
          )}
          </li>
        ))}
      </ul>

      {texto && visibles.length === 0 && (
        <p role="status" className="px-2 text-sm text-suave">
          Nadie coincide con «{busqueda.trim()}».
        </p>
      )}
      </div>

      {/* Fijo al final del panel, debajo de la lista. */}
      {pie && <div className="shrink-0 pt-2">{pie}</div>}
    </div>
  );
}
