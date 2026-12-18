import type { RefObject } from "react";
import { ModalAccesible } from "../ModalAccesible";

// Antes de que el navegador abra su selector, se dice qué se va a elegir (el selector no explica nada y confunde).
export function ModalElegirPantalla({
  iniciadorRef,
  alCerrar,
  alContinuar,
}: {
  iniciadorRef: RefObject<HTMLButtonElement | null>;
  alCerrar: () => void;
  alContinuar: () => void;
}) {
  return (
    <ModalAccesible
      titulo="Compartir pantalla"
      descripcion="Elige una pestaña, una ventana o la pantalla completa. Tu grupo verá lo que elijas."
      alCerrar={alCerrar}
      iniciadorRef={iniciadorRef}
    >
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secundario" onClick={alCerrar}>
          Cancelar
        </button>
        <button type="button" data-foco-inicial className="btn-principal" onClick={alContinuar}>
          Elegir qué compartir
        </button>
      </div>
    </ModalAccesible>
  );
}
