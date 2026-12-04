import type { AvisoPresencia } from "../../hooks/useSalaPersonas";

// Avisos breves cuando alguien entra o sale. Están en una región «status» para que el lector de
// pantalla los anuncie sin mover el foco (WCAG 4.1.3).
export function AvisosSala({ avisos }: { avisos: AvisoPresencia[] }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-20 z-40 flex flex-col items-center gap-2 sm:left-auto sm:right-6 sm:items-end"
    >
      {avisos.map((a) => (
        <p
          key={a.id}
          className="flex w-fit max-w-[calc(100vw-1.5rem)] items-start gap-2 rounded-2xl border border-borde bg-sala-tarjeta px-4 py-3 text-sm font-semibold shadow-lg dark:ring-1 dark:ring-white/10 sm:max-w-sm"
        >
          <span aria-hidden="true" className={`shrink-0 ${a.tipo === "entra" ? "text-exito" : "text-suave"}`}>
            {a.tipo === "entra" ? "＋" : "−"}
          </span>
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{a.texto}</span>
        </p>
      ))}
    </div>
  );
}
