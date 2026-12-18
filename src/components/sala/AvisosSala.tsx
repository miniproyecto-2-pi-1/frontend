import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AvisoPresencia } from "../../hooks/useSalaPersonas";

// Todos los avisos de la sala, en UNA sola pila arriba al centro del video (Figma D14, D19, D20 y M09):
//   1. los que se quedan (sin cámara ni micrófono, «Estás presentando»…): ocupan su lugar y empujan el video hacia abajo;
//   2. los que se van solos: flotan justo debajo, sobre el video, para que nada cambie de sitio cada vez que llega uno.
// Como están en la misma columna, ninguno puede tapar a otro.
const ICONOS = {
  hecho: <path d="m5 12 5 5 9-10" />,
  entra: <path d="m5 12 5 5 9-10" />,
  sale: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />,
  pantalla: <path d="M3 5h18v11H3ZM8 20h8M12 16v4" />,
  mano: <path d="M18 11V6.5a1.5 1.5 0 0 0-3 0V11M15 10V4.5a1.5 1.5 0 0 0-3 0V10M12 10V5.5a1.5 1.5 0 0 0-3 0V13l-2.2-2.2a1.6 1.6 0 0 0-2.3 2.2l4.3 5.6A6 6 0 0 0 18 15v-4" />,
  anfitrion: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8h.01" />,
  error: <path d="M12 3 2 21h20L12 3ZM12 10v5M12 18h.01" />,
};

const COLORES = {
  hecho: "bg-exito-fondo text-exito",
  entra: "bg-exito-fondo text-exito",
  sale: "bg-sala-tarjeta text-texto dark:ring-1 dark:ring-borde",
  pantalla: "bg-principal text-white",
  mano: "bg-principal text-white",
  anfitrion: "bg-sala-tarjeta text-texto dark:ring-1 dark:ring-borde",
  error: "bg-error-fondo text-error",
};

type TipoVisible = keyof typeof ICONOS;
type AvisoVisible = AvisoPresencia & { tipo: TipoVisible };

function Icono({ tipo, clase = "" }: { tipo: TipoVisible; clase?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-[18px] shrink-0 ${clase}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {ICONOS[tipo]}
    </svg>
  );
}

const COLORES_FIJO = { error: "bg-error-fondo text-error", principal: "bg-principal text-white", info: "bg-principal-suave text-enlace",
  // Color normal (como una tarjeta); el aviso se distingue por el ícono, que puede llevar su propio color.
  neutro: "bg-sala-tarjeta text-texto shadow-sm dark:ring-1 dark:ring-borde",
};

// Aviso que se queda mientras dure la situación. En celular el botón pasa abajo si no cabe, y la X sigue junto al texto.
export function AvisoFijo({
  color,
  icono,
  iconoClase,
  anunciar = false,
  accion,
  cerrar,
  children,
}: {
  color: keyof typeof COLORES_FIJO;
  icono: TipoVisible;
  iconoClase?: string; // color propio del ícono, por ejemplo «text-error»
  anunciar?: boolean; // false si ese mismo hecho ya lo anuncia un aviso temporal: no se lee dos veces
  accion?: ReactNode;
  cerrar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      data-aviso
      role={anunciar ? "status" : undefined}
      className={`flex w-full max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5 font-semibold sm:w-fit sm:flex-nowrap ${
        // El neutro es compacto, como el aviso de Participantes; los demás conservan su tamaño.
        color === "neutro" ? "rounded-xl px-3 py-1.5 text-xs" : "rounded-2xl px-3 py-2 text-xs sm:px-4 sm:text-sm"
      } ${COLORES_FIJO[color]}`}
    >
      <Icono tipo={icono} clase={iconoClase} />
      <span className="min-w-0 flex-1 basis-0 [overflow-wrap:anywhere] sm:flex-initial sm:basis-auto">{children}</span>
      {accion && <span className={`shrink-0 ${cerrar ? "max-sm:order-last max-sm:basis-full" : ""}`}>{accion}</span>}
      {cerrar}
    </div>
  );
}

// Con muchas llegadas a la vez solo se ven las últimas, para no tapar la sala. La más vieja se va primero.
const VISIBLES = 3;

export function AvisosSala({ fijos, avisos, errores = [] }: { fijos?: ReactNode; avisos: AvisoPresencia[]; errores?: string[] }) {
  // Lo que ya se ve de otra forma (íconos, reacciones, un aviso fijo…) solo se anuncia.
  const anuncios = avisos.filter((a) => a.tipo === "anuncio");
  const visibles = avisos.filter((a): a is AvisoVisible => a.tipo !== "anuncio").sort((a, b) => a.momento - b.momento);
  const lista = [
    ...errores.map((texto) => ({ id: texto, texto, tipo: "error" as const })),
    ...visibles.slice(-VISIBLES),
  ];

  // En celular la sala se desplaza: si la pila queda arriba, fuera de la vista, los temporales pasan al borde superior
  // de la pantalla. Si no, quien está leyendo el chat no vería la respuesta a lo que acaba de tocar.
  const pila = useRef<HTMLDivElement>(null);
  const [fuera, setFuera] = useState(false);
  useEffect(() => {
    const observador = new IntersectionObserver(([entrada]) => setFuera(!entrada.isIntersecting && entrada.boundingClientRect.top < 0));
    if (pila.current) observador.observe(pila.current);
    return () => observador.disconnect();
  }, []);

  return (
    <div data-pila-avisos className="relative z-10 flex shrink-0 flex-col items-center">
      <div ref={pila} aria-hidden="true" className="h-px w-full" />
      <div className="flex w-full flex-col items-center gap-2 not-empty:mb-2">{fijos}</div>
      {/* Región que el lector de pantalla anuncia sin mover el foco (WCAG 4.1.3). */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none z-40 flex flex-col items-center gap-2 ${fuera ? "fixed inset-x-2 top-2" : "absolute inset-x-0 top-full sm:inset-x-3"}`}
      >
        {lista.map((a) => (
          <p key={a.id} data-aviso className={`flex w-fit max-w-full items-center gap-2.5 rounded-2xl px-4 py-2 text-sm font-semibold shadow-lg ${COLORES[a.tipo]}`}>
            <Icono tipo={a.tipo} />
            <span className="min-w-0 [overflow-wrap:anywhere]">{a.texto}</span>
          </p>
        ))}
        {anuncios.map((a) => (
          <p key={a.id} className="sr-only">
            {a.texto}
          </p>
        ))}
      </div>
    </div>
  );
}
