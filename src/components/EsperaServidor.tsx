import { useEffect, useState } from "react";

// El servidor gratuito se duerme cuando nadie lo usa y tarda unos segundos en despertar. Si una acción demora,
// se avisa por qué (y se anuncia a los lectores de pantalla) en lugar de dejar la pantalla quieta.
export function EsperaServidor({ activo, demoraMs = 2000, className = "" }: { activo: boolean; demoraMs?: number; className?: string }) {
  const [demora, setDemora] = useState(false);

  useEffect(() => {
    if (!activo) {
      setDemora(false);
      return;
    }
    const espera = setTimeout(() => setDemora(true), demoraMs);
    return () => clearTimeout(espera);
  }, [activo, demoraMs]);

  return (
    <span role="status" aria-live="polite" className={`block ${className}`}>
      {activo && demora && <span className="block text-sm font-medium text-suave">Conectando con el servidor, puede tardar unos segundos…</span>}
    </span>
  );
}
