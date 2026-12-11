import { Avatar } from "../Avatar";
import type { EstadoModeracion } from "../../tiempoReal";
import type { Persona } from "../../tipos";

const CLASE_ACEPTAR = "min-h-8 rounded-lg bg-principal px-3 text-xs font-bold text-white hover:bg-[#5a30c9]";
const CLASE_OTRA = "min-h-8 rounded-lg bg-sala-tarjeta px-3 text-xs font-bold text-enlace ring-1 ring-borde hover:bg-principal-suave";

export function BotonesEntrada({ persona, alResponder }: { persona: Persona; alResponder: (uid: string, aceptar: boolean) => void }) {
  return (
    <span className="flex shrink-0 gap-1.5">
      <button type="button" aria-label={`Rechazar a ${persona.username}`} onClick={() => alResponder(persona.uid, false)} className={CLASE_OTRA}>
        Rechazar
      </button>
      <button type="button" aria-label={`Aceptar a ${persona.username}`} onClick={() => alResponder(persona.uid, true)} className={CLASE_ACEPTAR}>
        Aceptar
      </button>
    </span>
  );
}

// Arriba de la lista de participantes, solo para el anfitrión: quién espera entrar y a quién sacó de la sala.
export function PanelModeracion({
  moderacion,
  alResponder,
  alReadmitir,
}: {
  moderacion: EstadoModeracion;
  alResponder: (uid: string, aceptar: boolean) => void;
  alReadmitir: (uid: string) => void;
}) {
  const grupos = [
    { titulo: "Esperando entrar", personas: moderacion.esperando },
    { titulo: "Fuera de la sala", personas: moderacion.expulsados },
  ].filter((g) => g.personas.length > 0);
  if (grupos.length === 0) return null;

  return (
    <div className="mb-3 space-y-3 rounded-xl bg-sala-campo p-3">
      {grupos.map(({ titulo, personas }) => (
        <section key={titulo}>
          <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-suave">
            {titulo} · {personas.length}
          </h2>
          <ul aria-label={titulo} className="space-y-1">
            {personas.map((p) => (
              <li key={p.uid} className="flex min-w-0 items-center gap-2.5 py-1">
                <Avatar nombre={p.username} color={p.avatar} tam={30} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.username}</span>
                {titulo === "Esperando entrar" ? (
                  <BotonesEntrada persona={p} alResponder={alResponder} />
                ) : (
                  <button type="button" aria-label={`Dejar volver a ${p.username}`} onClick={() => alReadmitir(p.uid)} className={CLASE_OTRA}>
                    Dejar volver
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
