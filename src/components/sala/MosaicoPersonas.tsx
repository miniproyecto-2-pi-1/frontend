import { Avatar } from "../Avatar";
import type { Persona } from "../../tipos";

// Mosaico con una casilla por persona conectada, como en el prototipo. Por ahora cada casilla muestra el avatar
// con iniciales: el video y el audio llegan en el Sprint 4. Quien usa la pantalla aparece primero.
export function MosaicoPersonas({ personas, miUid }: { personas: Persona[]; miUid: string }) {
  const ordenadas = [...personas].sort((a, b) => Number(b.uid === miUid) - Number(a.uid === miUid));
  const cantidad = ordenadas.length;
  const visibles = cantidad > 4 ? ordenadas.slice(0, 4) : ordenadas;
  const adicionales = cantidad > 4 ? ordenadas.slice(4) : [];
  const columnas = cantidad === 1 ? "grid-cols-1" : cantidad >= 5 ? "grid-cols-2 xl:grid-cols-3" : "grid-cols-2";

  const tarjetaPersona = (persona: Persona) => (
    <li
      key={persona.uid}
      className={`relative grid min-h-28 w-full place-items-center justify-self-center rounded-xl border border-borde bg-principal-suave ${
        cantidad === 1
          ? "aspect-video max-w-4xl"
          : cantidad >= 5
            ? "aspect-[16/10]"
            : "aspect-[4/3]"
      }`}
    >
      <Avatar nombre={persona.username} color={persona.avatar} className="size-14 text-xl sm:size-16 sm:text-2xl" />
      <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-md border border-white/10 bg-[#201b34]/90 px-2 py-1 text-xs font-semibold text-white sm:bottom-3 sm:left-3 sm:px-3 sm:text-sm">
        {persona.username}
        {persona.uid === miUid && " (tú)"}
      </span>
    </li>
  );

  return (
    <ul
      aria-label="Personas en la sala"
      className={`barra-fina grid min-h-0 w-full content-start gap-3 overflow-y-auto overflow-x-hidden p-1 sm:gap-4 sm:p-2 ${columnas}`}
    >
      {cantidad === 0 ? (
        <li className="grid min-h-40 place-items-center rounded-xl border border-borde bg-principal-suave p-4 text-center text-sm text-suave">
          Aún no hay nadie más en la sala.
        </li>
      ) : (
        <>
          {visibles.map(tarjetaPersona)}
          {adicionales.length > 0 && (
            <li className="col-span-full min-w-0">
              <details className="group">
                <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-xl border border-dashed border-borde bg-sala-campo px-3 py-2 text-left transition-colors hover:bg-principal-suave focus-visible:outline focus-visible:outline-2 focus-visible:outline-enlace sm:px-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-principal text-sm font-bold text-white">
                    +{adicionales.length}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">Ver todos los participantes</span>
                    <span className="block text-xs text-suave">{cantidad} personas conectadas</span>
                  </span>
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <ul aria-label="Participantes adicionales" className={`barra-fina mt-3 grid max-h-[55dvh] grid-cols-2 content-start gap-3 overflow-y-auto overflow-x-hidden p-1 sm:gap-4 sm:p-2 ${cantidad >= 5 ? "xl:grid-cols-3" : ""}`}>
                  {adicionales.map(tarjetaPersona)}
                </ul>
              </details>
            </li>
          )}
        </>
      )}
    </ul>
  );
}
