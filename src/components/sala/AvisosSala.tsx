import type { AvisoPresencia } from "../../hooks/useSalaPersonas";

// Avisos breves arriba al centro del cuadro de video, como en el prototipo: verde cuando alguien se une,
// blanco cuando sale, morado cuando alguien empieza o deja de presentar y rojo si algo falla. Están en una región «status» para que el lector de
// pantalla los anuncie sin mover el foco (WCAG 4.1.3).
const ICONOS = {
  entra: <path d="m5 12 5 5 9-10" />,
  sale: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />,
  pantalla: <path d="M3 5h18v11H3ZM8 20h8M12 16v4" />,
  error: <path d="M12 3 2 21h20L12 3ZM12 10v5M12 18h.01" />,
};

const COLORES: Record<keyof typeof ICONOS, string> = {
  entra: "bg-exito-fondo text-exito",
  sale: "bg-sala-tarjeta text-texto dark:ring-1 dark:ring-white/10",
  pantalla: "bg-principal text-white",
  error: "bg-error-fondo text-error",
};

// Con muchas llegadas a la vez solo se ven las últimas, para no tapar la sala.
const VISIBLES = 3;

type AvisoVisible = AvisoPresencia & { tipo: keyof typeof ICONOS };

export function AvisosSala({ avisos, errores = [] }: { avisos: AvisoPresencia[]; errores?: string[] }) {
  // Los cambios de cámara y micrófono de los demás solo se anuncian: a la vista ya están los íconos de cada casilla.
  const anuncios = avisos.filter((a) => a.tipo === "medios");
  const visibles = avisos.filter((a): a is AvisoVisible => a.tipo !== "medios");
  const lista = [
    ...errores.map((texto) => ({ id: texto, texto, tipo: "error" as const })),
    ...visibles.slice(-VISIBLES),
  ];

  return (
    <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col items-center gap-2">
      {lista.map((a) => (
        <p key={a.id} className={`flex w-fit max-w-full items-center gap-2.5 rounded-2xl px-4 py-2 text-sm font-semibold shadow-lg ${COLORES[a.tipo]}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            {ICONOS[a.tipo]}
          </svg>
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{a.texto}</span>
        </p>
      ))}
      {anuncios.map((a) => (
        <p key={a.id} className="sr-only">
          {a.texto}
        </p>
      ))}
    </div>
  );
}
