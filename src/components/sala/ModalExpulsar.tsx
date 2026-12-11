import { useState, type RefObject } from "react";
import { ModalAccesible } from "../ModalAccesible";

// Confirmación para sacar a alguien: lo corta en medio de la clase y ya no puede volver solo.
export function ModalExpulsar({
  nombre,
  iniciadorRef,
  alCerrar,
  alConfirmar,
}: {
  nombre: string;
  iniciadorRef: RefObject<HTMLButtonElement | null>;
  alCerrar: () => void;
  alConfirmar: () => Promise<unknown>;
}) {
  const [sacando, setSacando] = useState(false);

  async function confirmar() {
    setSacando(true);
    await alConfirmar();
    alCerrar(); // si no se pudo, el motivo ya se muestra en los avisos de la sala
  }

  return (
    <ModalAccesible
      titulo={`¿Sacar a ${nombre} de la sala?`}
      descripcion="Saldrá del chat y de la videollamada, y no podrá volver a entrar. Si cambias de opinión, puedes dejarlo volver desde Participantes."
      alCerrar={alCerrar}
      ocupado={sacando}
      iniciadorRef={iniciadorRef}
    >
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" data-foco-inicial className="btn-secundario" disabled={sacando} onClick={alCerrar}>
          Cancelar
        </button>
        <button type="button" className="btn-principal border-[#b3261e] bg-[#b3261e] disabled:opacity-60" disabled={sacando} onClick={() => void confirmar()}>
          {sacando ? "Sacando…" : "Sacar de la sala"}
        </button>
      </div>
    </ModalAccesible>
  );
}
