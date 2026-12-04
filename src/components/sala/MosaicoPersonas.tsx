import { useEffect, useRef, type ReactNode } from "react";
import { Avatar } from "../Avatar";
import { IndicadorVoz } from "./IndicadorVoz";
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

function Indicador({ children, texto, className }: { children: ReactNode; texto: string; className: string }) {
  return (
    <span title={texto} className={`grid size-7 place-items-center rounded-full text-white ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

const CLASE_NOMBRE =
  "absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] rounded-md border border-white/10 bg-[#201b34]/90 px-2 py-1 text-xs font-semibold text-white sm:bottom-3 sm:left-3 sm:px-3 sm:text-sm";

// Mosaico con una casilla por persona conectada, como en el prototipo. Tu casilla muestra tu video si la cámara
// está encendida; las demás muestran el avatar hasta que se conecte el video entre navegadores (TS-03).
// Quien usa la pantalla aparece primero.
export function MosaicoPersonas({ personas, miUid, medios }: { personas: Persona[]; miUid: string; medios?: MediosPropios }) {
  const ordenadas = [...personas].sort((a, b) => Number(b.uid === miUid) - Number(a.uid === miUid));
  const cantidad = ordenadas.length;
  const visibles = cantidad > 4 ? ordenadas.slice(0, 4) : ordenadas;
  const adicionales = cantidad > 4 ? ordenadas.slice(4) : [];
  const columnas = cantidad === 1 ? "grid-cols-1" : cantidad >= 5 ? "grid-cols-2 xl:grid-cols-3" : "grid-cols-2";

  const tarjetaPersona = (persona: Persona) => {
    // Solo se conoce el estado de tu cámara y tu micrófono; el de los demás no se inventa.
    const propios = persona.uid === miUid ? medios : undefined;
    const conVideo = Boolean(propios?.camara && propios.flujo);

    const etiqueta = (
      <span className="min-w-0 truncate">
        {persona.username}
        {persona.uid === miUid && " (tú)"}
      </span>
    );

    return (
    <li
      key={persona.uid}
      aria-label={
        propios
          ? `${persona.username} (tú), micrófono ${propios.microfono ? "encendido" : "apagado"}, cámara ${propios.camara ? "encendida" : "apagada"}`
          : undefined
      }
      className={`relative grid w-full place-items-center justify-self-center overflow-hidden rounded-xl border border-borde bg-principal-suave ${
        cantidad >= 5 ? "aspect-[16/10] min-h-28" : "h-full min-h-0"
      }`}
    >
      {conVideo ? (
        <VideoPropio flujo={propios!.flujo!} />
      ) : (
        <Avatar nombre={persona.username} color={persona.avatar} className="size-14 text-xl sm:size-16 sm:text-2xl" />
      )}
      {propios?.encendiendo && <span className="absolute inset-x-2 top-2 text-center text-sm font-semibold">Encendiendo tu cámara…</span>}
      {propios && !propios.encendiendo && (
        <span className="absolute right-2 top-2 flex gap-1.5">
          {!propios.microfono && (
            <Indicador texto="Micrófono apagado" className="bg-[#dc2626]">
              <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.2 5.6M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18" />
            </Indicador>
          )}
          {!propios.camara && (
            <Indicador texto="Cámara apagada" className="bg-[#201b34]/80">
              <path d="M10.6 7H13a2 2 0 0 1 2 2v2.4M15 11l6-3v8l-2.2-1.1M3 7h2M3 7v8a2 2 0 0 0 2 2h8a2 2 0 0 0 1.4-.6M3 3l18 18" />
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
    <ul
      aria-label="Personas en la sala"
      className={`barra-fina grid min-h-0 w-full gap-3 overflow-x-hidden p-1 sm:gap-4 sm:p-2 ${
        cantidad >= 5 ? "content-start overflow-y-auto" : `h-full overflow-hidden ${cantidad > 2 ? "grid-rows-2" : "grid-rows-1"}`
      } ${columnas}`}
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
