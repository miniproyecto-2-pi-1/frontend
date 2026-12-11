import { useEffect, useId, useState, type RefObject } from "react";
import type { TipoDispositivo, useMediosPropios } from "../../hooks/useMediosPropios";
import { ModalAccesible } from "../ModalAccesible";

const TIPOS: { tipo: TipoDispositivo; clase: MediaDeviceKind; texto: string; vacio: string }[] = [
  { tipo: "video", clase: "videoinput", texto: "Cámara", vacio: "No encontramos ninguna cámara." },
  { tipo: "audio", clase: "audioinput", texto: "Micrófono", vacio: "No encontramos ningún micrófono." },
];

// Elegir la cámara y el micrófono cuando hay varios. El cambio se aplica al elegir y los demás lo reciben sin cortes.
export function ModalDispositivos({
  medios,
  iniciadorRef,
  alCerrar,
}: {
  medios: ReturnType<typeof useMediosPropios>;
  iniciadorRef: RefObject<HTMLButtonElement | null>;
  alCerrar: () => void;
}) {
  const id = useId();
  const [dispositivos, setDispositivos] = useState<MediaDeviceInfo[]>([]);
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState("");

  // La lista se actualiza si se conecta o desconecta uno con la ventana abierta.
  useEffect(() => {
    const leer = () => navigator.mediaDevices.enumerateDevices().then(setDispositivos, () => setDispositivos([]));
    void leer();
    navigator.mediaDevices.addEventListener("devicechange", leer);
    return () => navigator.mediaDevices.removeEventListener("devicechange", leer);
  }, [medios.flujo]);

  async function elegir(tipo: TipoDispositivo, dispositivo: string, texto: string) {
    setCambiando(true);
    setError("");
    const pudo = await medios.cambiarDispositivo(tipo, dispositivo);
    setCambiando(false);
    if (!pudo) setError(`No pudimos usar ese dispositivo (${texto.toLowerCase()}). Revisa que esté conectado y que otra aplicación no lo esté usando.`);
  }

  return (
    <ModalAccesible titulo="Cámara y micrófono" alCerrar={alCerrar} iniciadorRef={iniciadorRef}>
      <div className="mb-5 space-y-4">
        {TIPOS.map(({ tipo, clase, texto, vacio }) => {
          const opciones = dispositivos.filter((d) => d.kind === clase && d.deviceId !== "");
          return (
            <div key={tipo}>
              <label htmlFor={`${id}-${tipo}`} className="mb-1 block font-bold">
                {texto}
              </label>
              {opciones.length === 0 ? (
                <p className="text-sm text-suave">{vacio}</p>
              ) : (
                // aria-disabled y no disabled: al cambiar, el foco se queda en la lista.
                <select
                  id={`${id}-${tipo}`}
                  className="campo"
                  aria-disabled={cambiando}
                  value={medios.dispositivoActual(tipo) ?? opciones[0].deviceId}
                  onChange={(e) => !cambiando && void elegir(tipo, e.target.value, texto)}
                >
                  {opciones.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `${texto} ${i + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>
          );
        })}
        {error && (
          <p role="alert" className="rounded-lg bg-error-fondo p-3 text-sm font-medium text-error">
            {error}
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={alCerrar} className="btn-principal">
          Listo
        </button>
      </div>
    </ModalAccesible>
  );
}
