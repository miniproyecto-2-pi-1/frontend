import { useId, type ReactNode } from "react";

// Lo que puedes hacer con otra persona desde la lista de participantes. Se abre debajo de su fila (no flotando encima),
// porque la lista se desplaza y un menú flotante quedaría cortado.
export function OpcionesPersona({
  nombre,
  volumen,
  alCambiarVolumen,
  children,
}: {
  nombre: string;
  volumen: number | null; // 0 a 1; null si no está en la videollamada: no hay nada que oír
  alCambiarVolumen: (volumen: number) => void;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-2 rounded-xl bg-sala-campo p-3 text-sm">
      {volumen !== null && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={id} className="font-semibold">
              Volumen de {nombre} <span className="font-normal text-suave">(solo para ti)</span>
            </label>
            <button
              type="button"
              aria-pressed={volumen === 0}
              aria-label={`Silenciar a ${nombre} solo para ti`}
              onClick={() => alCambiarVolumen(volumen === 0 ? 1 : 0)}
              className={`min-h-8 rounded-lg px-2.5 text-xs font-bold ${volumen === 0 ? "bg-error-fondo text-error" : "bg-principal-suave text-enlace hover:bg-principal hover:text-white"}`}
            >
              {volumen === 0 ? "Silenciado" : "Silenciar"}
            </button>
          </div>
          <input
            id={id}
            type="range"
            min={0}
            max={100}
            step={10}
            value={Math.round(volumen * 100)}
            aria-valuetext={`${Math.round(volumen * 100)} %`}
            onChange={(e) => alCambiarVolumen(Number(e.target.value) / 100)}
            className="h-7 w-full accent-principal"
          />
        </div>
      )}
      {children}
    </div>
  );
}
