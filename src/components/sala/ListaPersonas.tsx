import { useId, useState } from "react";
import { Avatar } from "../Avatar";
import { estadoPersona, type MediosPropios } from "./estadoPersona";
import { IconoMedio } from "./IconosMedios";
import type { ParRemoto } from "../../hooks/useVideollamada";
import type { Persona } from "../../tipos";

// Ícono de la lista con su texto: «micrófono apagado» no se distingue solo por el color, también va tachado.
function Estado({ tipo, texto, className }: { tipo: Parameters<typeof IconoMedio>[0]["tipo"]; texto: string; className: string }) {
  return (
    <span title={texto} className={`grid size-7 place-items-center rounded-full ${className}`}>
      <IconoMedio tipo={tipo} />
      <span className="sr-only">{texto}.</span>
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
}: {
  personas: Persona[];
  miUid: string;
  anfitrionUid?: string;
  soyAnfitrion: boolean;
  // Estado de cámara, micrófono y pantalla (US-13). «medios» es el mío, y solo cuenta si estoy en la videollamada.
  medios?: MediosPropios;
  remotos?: ParRemoto[];
  enVideollamada?: boolean;
}) {
  const rolDe = (uid: string): Rol => {
    if (anfitrionUid) return uid === anfitrionUid ? "Anfitrión" : "Invitado";
    if (uid === miUid) return soyAnfitrion ? "Anfitrión" : "Invitado";
    return soyAnfitrion ? "Invitado" : null;
  };
  const [busqueda, setBusqueda] = useState("");
  const idBusqueda = useId();

  const texto = busqueda.trim().toLowerCase();
  const visibles = [...personas]
    .sort((a, b) => Number(b.uid === miUid) - Number(a.uid === miUid))
    .filter((p) => p.username.toLowerCase().includes(texto))
    .map((p) => ({ ...p, estado: estadoPersona(p, { miUid, medios, remotos, enVideollamada }) }));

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

      <h2 className="mb-1 mt-4 shrink-0 px-2 text-xs font-bold uppercase tracking-wider text-suave">En línea · {visibles.length}</h2>

      <ul aria-label="Personas en línea" className="barra-fina min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain pr-1">
        {visibles.map((p) => (
          <li key={p.uid} className={`flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 ${p.uid === miUid ? "bg-sala-campo" : ""}`}>
            <span className="relative shrink-0">
              <Avatar nombre={p.username} color={p.avatar} tam={40} />
              <span aria-hidden="true" className="absolute -bottom-px -right-px size-3 rounded-full border-[2.5px] border-sala-tarjeta bg-exito" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate font-bold">{p.username}</span>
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
              <span className="block text-sm text-suave">
                {p.uid === miUid ? "Tú · " : ""}
                {p.estado.presentando ? "Presentando su pantalla" : p.estado.soloChat ? "Solo en el chat" : "En línea"}
              </span>
            </span>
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
          </li>
        ))}
      </ul>

      {texto && visibles.length === 0 && (
        <p role="status" className="px-2 text-sm text-suave">
          Nadie coincide con «{busqueda.trim()}».
        </p>
      )}
    </div>
  );
}
