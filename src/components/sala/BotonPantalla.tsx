import { useId, type ReactNode } from "react";

// Botón «Compartir pantalla» de la barra de controles (US-14).
// Cuando no se puede usar queda con aria-disabled (y no con disabled): así conserva el foco del teclado y el lector
// de pantalla lee el motivo.
export function BotonPantalla({
  compartiendo,
  motivo,
  alPulsar,
  className,
  children,
}: {
  compartiendo: boolean;
  motivo: string; // por qué no se puede compartir ahora; vacío si sí se puede
  alPulsar: () => void;
  className: string;
  children: ReactNode;
}) {
  const id = useId();
  const nombre = compartiendo ? "Dejar de compartir pantalla" : "Compartir pantalla";
  const estilo = compartiendo
    ? "bg-principal text-white hover:bg-[#5b35c4]"
    : motivo
      ? "cursor-not-allowed bg-sala-campo text-suave opacity-60"
      : "bg-sala-campo text-texto hover:bg-principal-suave";

  return (
    <>
      <button
        type="button"
        onClick={() => !motivo && alPulsar()}
        aria-pressed={compartiendo}
        aria-disabled={motivo !== ""}
        aria-label={nombre}
        aria-describedby={motivo ? id : undefined}
        title={motivo || nombre}
        className={`${className} ${estilo}`}
      >
        {children}
      </button>
      {motivo && (
        <span id={id} className="sr-only">
          {motivo}
        </span>
      )}
    </>
  );
}
