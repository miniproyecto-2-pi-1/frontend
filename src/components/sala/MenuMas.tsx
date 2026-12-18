import type { ReactNode } from "react";
import { useDesplegable } from "../../hooks/useDesplegable";

export interface OpcionMas {
  texto: string;
  ruta: string; // dibujo del ícono
  soloCelular?: boolean; // en computador ya tiene su propio botón en la barra
  // Recibe el botón «Más opciones», para devolverle el foco al cerrar lo que se abra.
  alElegir: (boton: HTMLButtonElement | null) => void;
}

// Botón «Más opciones» de la barra de controles. El panel se abre hacia arriba, porque la barra va abajo; en celular horizontal, hacia la
// izquierda, porque va a la derecha.
// «nombre» e «icono» permiten usarlo también para otro botón de la barra con su panel propio (por ejemplo, Reacciones).
export function MenuMas({
  opciones,
  alerta = false,
  className,
  nombre = "Más opciones",
  icono,
  children,
}: {
  opciones: OpcionMas[];
  alerta?: boolean;
  className: string;
  nombre?: string;
  icono?: ReactNode;
  children?: ReactNode;
}) {
  const menu = useDesplegable("");

  return (
    <div ref={menu.contenedor} className="relative">
      <button
        {...menu.propsBoton}
        aria-label={nombre}
        title={nombre}
        className={`${className} ${menu.abierto ? "bg-principal-suave text-enlace" : "bg-sala-campo text-texto hover:bg-principal-suave"} ${alerta ? "max-sm:bg-error-fondo max-sm:text-error acostado:bg-error-fondo acostado:text-error" : ""}`}
      >
        {icono ?? (
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        )}
      </button>
      <div
        {...menu.propsPanel}
        className="absolute bottom-full left-1/2 z-30 mb-4 w-72 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-2xl bg-sala-tarjeta p-2 text-texto shadow-[0_10px_34px_rgba(80,50,160,0.3)] ring-1 ring-borde max-sm:-translate-x-[60%] acostado:bottom-0 acostado:left-auto acostado:right-full acostado:mb-0 acostado:mr-3 acostado:translate-x-0"
      >
        {children}
        {opciones.length > 0 && <ul className="flex flex-col gap-0.5">
          {opciones.map((opcion) => (
            <li key={opcion.texto} className={opcion.soloCelular ? "sm:hidden acostado:block" : ""}>
              <button
                type="button"
                onClick={() => {
                  menu.cerrar(true);
                  opcion.alElegir(menu.propsBoton.ref.current);
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold hover:bg-sala-campo"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={opcion.ruta} />
                </svg>
                {opcion.texto}
              </button>
            </li>
          ))}
        </ul>}
      </div>
    </div>
  );
}
