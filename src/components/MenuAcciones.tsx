import { useLayoutEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useDesplegable } from "../hooks/useDesplegable";

export interface AccionMenu {
  texto: string;
  icono: "editar" | "eliminar" | "espera";
  // Acción delicada (por ejemplo eliminar): se separa del resto y va en el color de error.
  peligro?: boolean;
  // Recibe el botón de tres puntos para que, al cerrar la ventana que abra la acción, el foco vuelva a él.
  alElegir: (boton: HTMLButtonElement | null) => void;
}

interface Props {
  // Nombre accesible del botón; el ⋯ solo no dice nada a un lector de pantalla.
  etiqueta: string;
  acciones: AccionMenu[];
  // Sobre el color de una tarjeta (icono blanco) o sobre el fondo normal (icono de enlace).
  sobreColor?: boolean;
  // Círculo con borde alrededor de los tres puntos (en el encabezado de la sala); sin él, solo los puntos (en las tarjetas).
  contorno?: boolean;
  // Hacia dónde se abre el panel: «izquierda» (por defecto) lo alinea al borde derecho del botón; «derecha» lo abre a la
  // derecha del botón si cabe en la pantalla (si no, cae a la izquierda para no cortarse).
  abrirHacia?: "izquierda" | "derecha";
  className?: string;
}

const ANCHO_PANEL = 224; // w-56

const ICONOS = {
  editar: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  espera: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  eliminar: (
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
};

// Botón de tres puntos (⋯) con las acciones de una sala. Usa el mismo menú desplegable que el de la cuenta
// (useDesplegable): se abre con Enter o Espacio, se recorre con Tab, y Esc lo cierra devolviendo el foco al botón.
export function MenuAcciones({ etiqueta, acciones, sobreColor = false, contorno = false, abrirHacia = "izquierda", className = "" }: Props) {
  const { pathname } = useLocation();
  const menu = useDesplegable(pathname);
  const [cabeADerecha, setCabeADerecha] = useState(true);
  useLayoutEffect(() => {
    if (!menu.abierto || abrirHacia !== "derecha") return;
    const izquierda = menu.contenedor.current?.getBoundingClientRect().left ?? 0;
    setCabeADerecha(izquierda + ANCHO_PANEL + 8 <= window.innerWidth);
  }, [menu.abierto, abrirHacia, menu.contenedor]);

  return (
    // Si quien lo usa lo posiciona con «absolute», ya es punto de referencia del panel; si no, se le da «relative».
    <div ref={menu.contenedor} className={className.includes("absolute") ? className : `relative ${className}`}>
      <button
        {...menu.propsBoton}
        aria-label={etiqueta}
        aria-haspopup="true"
        className={`inline-flex size-11 items-center justify-center rounded-xl ${
          sobreColor ? "text-white hover:bg-white/20" : `text-enlace hover:bg-superficie ${contorno ? "border-[1.5px] border-enlace" : ""}`
        } ${menu.abierto ? (sobreColor ? "bg-white/25" : "bg-superficie") : ""}`}
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </button>

      <div
        {...menu.propsPanel}
        className={`absolute ${abrirHacia === "derecha" && cabeADerecha ? "left-0" : "right-0"} top-full z-30 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-2xl bg-sala-tarjeta p-2 text-left text-texto shadow-[0_10px_34px_rgba(80,50,160,0.2)] dark:ring-1 dark:ring-white/10`}
      >
        <ul className="flex flex-col gap-1">
          {acciones.map((accion, i) => (
            <li key={accion.texto}>
              {accion.peligro && i > 0 && <hr className="my-1 border-borde" />}
              <button
                type="button"
                className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left font-semibold hover:bg-sala-campo ${
                  accion.peligro ? "text-error" : "text-texto"
                }`}
                onClick={() => {
                  menu.cerrar(false);
                  accion.alElegir(menu.propsBoton.ref.current);
                }}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {ICONOS[accion.icono]}
                </svg>
                {accion.texto}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
