import { useEffect, useRef } from "react";

// Atajos de teclado de la sala. Siempre llevan Ctrl (⌘ en Mac): una letra sola molestaría al escribir en el chat y a
// quien usa lector de pantalla o control por voz (WCAG 2.1.4).
const ES_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const TECLA = ES_MAC ? "⌘" : "Ctrl";

export const ATAJOS = {
  microfono: { texto: `${TECLA} + D`, aria: ES_MAC ? "Meta+D" : "Control+D", accion: "Encender o apagar tu micrófono" },
  camara: { texto: `${TECLA} + E`, aria: ES_MAC ? "Meta+E" : "Control+E", accion: "Encender o apagar tu cámara" },
  mano: { texto: ES_MAC ? "Ctrl + ⌘ + H" : "Ctrl + Alt + H", aria: ES_MAC ? "Control+Meta+H" : "Control+Alt+H", accion: "Levantar o bajar la mano" },
};

export type NombreAtajo = keyof typeof ATAJOS;

function cual(evento: KeyboardEvent): NombreAtajo | null {
  if (evento.code === "KeyH" && evento.ctrlKey && !evento.shiftKey && (ES_MAC ? evento.metaKey : evento.altKey)) return "mano";
  const conTecla = ES_MAC ? evento.metaKey && !evento.ctrlKey : evento.ctrlKey && !evento.metaKey;
  // Sin Alt: en Windows, AltGr llega como Ctrl + Alt, y AltGr + E escribe «€».
  if (!conTecla || evento.shiftKey || evento.altKey) return null;
  const tecla = evento.key.toLowerCase();
  return tecla === "d" ? "microfono" : tecla === "e" ? "camara" : null;
}

export function useAtajos(activos: boolean, acciones: Record<NombreAtajo, () => void>) {
  const ultimas = useRef(acciones);
  ultimas.current = acciones;

  useEffect(() => {
    if (!activos) return;
    const alTeclear = (evento: KeyboardEvent) => {
      const nombre = cual(evento);
      if (!nombre) return;
      evento.preventDefault(); // si no, el navegador guarda la página en favoritos o va a la barra de búsqueda
      // Con una ventana abierta (permisos, confirmar…) lo que hay detrás no responde.
      if (evento.repeat || document.querySelector('[aria-modal="true"]')) return;
      ultimas.current[nombre]();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [activos]);
}
