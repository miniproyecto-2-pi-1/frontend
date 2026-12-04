import { useRef } from "react";
import { ModalAccesible } from "../ModalAccesible";

// Ventanas para pedir el permiso de cámara y micrófono y para explicar cómo habilitarlo (US-12).
// Nunca bloquean la sala: siempre se puede seguir solo con el chat.
export function VentanaPedirPermiso({ alPermitir, alOmitir }: { alPermitir: () => void; alOmitir: () => void }) {
  const sinIniciador = useRef<HTMLButtonElement>(null);

  return (
    <ModalAccesible
      titulo="Permite el acceso a tu cámara y micrófono"
      descripcion="Tu navegador te va a preguntar. Elige «Permitir» para usarlos en la sala."
      alCerrar={alOmitir}
      iniciadorRef={sinIniciador}
    >
      <div className="flex flex-col-reverse gap-2">
        <button type="button" onClick={alOmitir} className="btn-secundario">
          Continuar sin cámara ni micrófono
        </button>
        <button type="button" data-foco-inicial onClick={alPermitir} className="btn-principal">
          Permitir cámara y micrófono
        </button>
      </div>
    </ModalAccesible>
  );
}

const PASOS = [
  "Toca el candado o el ícono de ajustes junto a la dirección de la página.",
  "En «Cámara» y «Micrófono» elige «Permitir».",
  "Vuelve aquí y toca «Ya lo activé, reintentar». Si no funciona, recarga la página.",
];

export function VentanaPermisoDenegado({ alReintentar, alSeguir }: { alReintentar: () => void; alSeguir: () => void }) {
  const sinIniciador = useRef<HTMLButtonElement>(null);

  return (
    <ModalAccesible
      titulo="No pudimos usar tu cámara ni tu micrófono"
      descripcion="Bloqueaste el permiso en el navegador. Puedes activarlo así:"
      alCerrar={alSeguir}
      iniciadorRef={sinIniciador}
    >
      <ol className="mb-5 space-y-3 text-sm">
        {PASOS.map((paso, indice) => (
          <li key={paso} className="flex items-start gap-2">
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-principal text-xs font-bold text-white">
              {indice + 1}
            </span>
            <span className="pt-0.5">{paso}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col-reverse gap-2">
        <button type="button" onClick={alSeguir} className="btn-secundario">
          Seguir solo con el chat
        </button>
        <button type="button" data-foco-inicial onClick={alReintentar} className="btn-principal">
          Ya lo activé, reintentar
        </button>
      </div>
    </ModalAccesible>
  );
}
