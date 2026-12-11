import type { RefObject } from "react";
import { ATAJOS } from "../../hooks/useAtajos";
import { ModalAccesible } from "../ModalAccesible";

export function ModalAtajos({ iniciadorRef, alCerrar }: { iniciadorRef: RefObject<HTMLButtonElement | null>; alCerrar: () => void }) {
  return (
    <ModalAccesible titulo="Atajos de teclado" alCerrar={alCerrar} iniciadorRef={iniciadorRef}>
      <dl className="mb-5 divide-y divide-borde">
        {Object.values(ATAJOS).map((atajo) => (
          <div key={atajo.texto} className="flex items-center justify-between gap-4 py-2.5">
            <dt>{atajo.accion}</dt>
            <dd className="shrink-0">
              <kbd className="rounded-md border border-borde bg-superficie px-2 py-1 font-mono text-sm">{atajo.texto}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-end">
        <button type="button" data-foco-inicial onClick={alCerrar} className="btn-principal">
          Entendido
        </button>
      </div>
    </ModalAccesible>
  );
}
