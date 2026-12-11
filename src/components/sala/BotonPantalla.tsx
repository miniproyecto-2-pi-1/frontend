import { useId, useState, type ReactNode } from "react";

// Botón «Compartir pantalla» de la barra de controles (US-14).
// Cuando no se puede usar queda con aria-disabled (y no con disabled): así conserva el foco del teclado. El motivo lo
// lee el lector de pantalla (aria-describedby) y se ve al pasar el mouse, al enfocar el botón o al tocarlo.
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
  const [visible, setVisible] = useState(false);
  const nombre = compartiendo ? "Dejar de compartir pantalla" : "Compartir pantalla";
  const estilo = compartiendo
    ? "bg-principal text-white hover:brightness-110"
    : motivo
      ? "cursor-not-allowed bg-sala-campo text-suave opacity-60"
      : "bg-sala-campo text-texto hover:bg-principal-suave";

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      onKeyDown={(e) => e.key === "Escape" && setVisible(false)} // se puede quitar sin mover el foco (WCAG 1.4.13)
    >
      <button
        type="button"
        data-control="pantalla"
        onClick={() => (motivo ? setVisible(true) : alPulsar())}
        aria-pressed={compartiendo}
        aria-disabled={motivo !== ""}
        aria-label={nombre}
        aria-describedby={motivo ? id : undefined}
        title={motivo ? undefined : nombre}
        className={`${className} ${estilo}`}
      >
        {children}
      </button>
      {motivo && (
        <span
          id={id}
          role="tooltip"
          className={visible ? "absolute bottom-full left-1/2 z-30 mb-3 w-max max-w-52 -translate-x-1/2 rounded-lg bg-texto px-3 py-1.5 text-center text-xs font-semibold text-fondo shadow-lg acostado:bottom-auto acostado:left-auto acostado:right-full acostado:top-1/2 acostado:mb-0 acostado:mr-3 acostado:-translate-y-1/2 acostado:translate-x-0" : "sr-only"}
        >
          {motivo}
        </span>
      )}
    </span>
  );
}
