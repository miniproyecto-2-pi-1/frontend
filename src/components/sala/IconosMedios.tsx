import type { ReactNode } from "react";

// Dibujos de cámara, micrófono y pantalla que comparten el mosaico y la lista de participantes.
const RUTAS = {
  microfono: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3",
  microfonoApagado: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.2 5.6M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18",
  camara: "M3 7h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3ZM15 11l6-3v8l-6-3",
  camaraApagada: "M10.6 7H13a2 2 0 0 1 2 2v2.4M15 11l6-3v8l-2.2-1.1M3 7h2M3 7v8a2 2 0 0 0 2 2h8a2 2 0 0 0 1.4-.6M3 3l18 18",
  pantalla: "M3 5h18v11H3ZM8 20h8M12 16v4",
};

export function IconoMedio({ tipo, className = "size-4" }: { tipo: keyof typeof RUTAS; className?: string }): ReactNode {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={RUTAS[tipo]} />
    </svg>
  );
}
