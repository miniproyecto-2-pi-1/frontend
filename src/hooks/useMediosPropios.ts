import { useCallback, useEffect, useRef, useState } from "react";

// Cámara y micrófono de quien usa la pantalla (US-12). Todo ocurre en el navegador: aquí no se envía
// nada a otras personas; para eso hace falta la señalización del servidor (TS-03).
export type EstadoMedios =
  | "preguntando" // se explica para qué se van a pedir, antes de que pregunte el navegador
  | "pidiendo" // el navegador está preguntando o encendiendo los dispositivos
  | "activo" // hay al menos cámara o micrófono
  | "denegado" // la persona (o el navegador) bloqueó el permiso
  | "fallo" // no hay dispositivos, están ocupados o el navegador no lo permite
  | "omitido"; // decidió seguir sin cámara ni micrófono

const nombreError = (e: unknown) => (e instanceof DOMException ? e.name : "");
const esBloqueo = (e: unknown) => nombreError(e) === "NotAllowedError" || nombreError(e) === "SecurityError";

function mensajeFallo(e: unknown): string {
  if (nombreError(e) === "NotFoundError") return "No encontramos una cámara ni un micrófono en este equipo.";
  if (nombreError(e) === "NotReadableError") return "Otra aplicación está usando tu cámara o tu micrófono. Ciérrala e inténtalo de nuevo.";
  return "No pudimos encender tu cámara ni tu micrófono. Inténtalo de nuevo.";
}

// Pide los dos. Si falta uno de los dispositivos, se queda con el que sí funcione.
async function pedirDispositivos(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  } catch (error) {
    if (esBloqueo(error)) throw error;
    for (const restriccion of [{ audio: true }, { video: true }]) {
      try {
        return await navigator.mediaDevices.getUserMedia(restriccion);
      } catch {
        // se intenta con el siguiente
      }
    }
    throw error;
  }
}

const apagar = (flujo: MediaStream | null) => flujo?.getTracks().forEach((pista) => pista.stop());

export function useMediosPropios(salaId: string) {
  const [estado, setEstado] = useState<EstadoMedios>("preguntando");
  const [flujo, setFlujo] = useState<MediaStream | null>(null);
  const [microfono, setMicrofono] = useState(false);
  const [camara, setCamara] = useState(false);
  const [error, setError] = useState("");
  const flujoRef = useRef<MediaStream | null>(null);
  // Cambia cada vez que se apaga todo: así una respuesta que llega tarde no vuelve a encender nada.
  const turno = useRef(0);
  const encendiendo = useRef(false);

  // Si el dispositivo se desconecta u otra aplicación lo toma, se refleja como apagado.
  // (Detener una pista desde aquí no dispara «ended».)
  const vigilar = useCallback((pista: MediaStreamTrack) => {
    pista.addEventListener("ended", () => {
      flujoRef.current?.removeTrack(pista);
      (pista.kind === "video" ? setCamara : setMicrofono)(false);
    });
  }, []);

  const detener = useCallback(() => {
    turno.current += 1;
    apagar(flujoRef.current);
    flujoRef.current = null;
    setFlujo(null);
    setMicrofono(false);
    setCamara(false);
  }, []);

  // Al salir de la sala (o pasar a otra) se apagan la cámara y el micrófono.
  useEffect(() => {
    setEstado("preguntando");
    setError("");
    return detener;
  }, [salaId, detener]);

  const pedir = useCallback(async () => {
    detener();
    const miTurno = turno.current;
    setError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador no permite usar la cámara ni el micrófono en esta página.");
      setEstado("fallo");
      return;
    }

    setEstado("pidiendo");
    try {
      const nuevo = await pedirDispositivos();
      if (miTurno !== turno.current) {
        apagar(nuevo);
        return;
      }
      nuevo.getTracks().forEach(vigilar);
      flujoRef.current = nuevo;
      setFlujo(nuevo);
      setMicrofono(nuevo.getAudioTracks().length > 0);
      setCamara(nuevo.getVideoTracks().length > 0);
      setEstado("activo");
    } catch (e) {
      if (miTurno !== turno.current) return;
      if (esBloqueo(e)) {
        setEstado("denegado");
      } else {
        setError(mensajeFallo(e));
        setEstado("fallo");
      }
    }
  }, [detener, vigilar]);

  const omitir = useCallback(() => {
    detener();
    setEstado("omitido");
  }, [detener]);

  // Vuelve a pedir un solo dispositivo y lo suma a lo que ya está encendido.
  const sumar = useCallback(
    async (restriccion: MediaStreamConstraints): Promise<boolean> => {
      const actual = flujoRef.current;
      if (!actual || encendiendo.current) return false;
      encendiendo.current = true;
      const miTurno = turno.current;
      try {
        const nuevo = await navigator.mediaDevices.getUserMedia(restriccion);
        if (miTurno !== turno.current) {
          apagar(nuevo);
          return false;
        }
        nuevo.getTracks().forEach((pista) => {
          vigilar(pista);
          actual.addTrack(pista);
        });
        return true;
      } catch {
        return false;
      } finally {
        encendiendo.current = false;
      }
    },
    [vigilar],
  );

  // El micrófono solo se silencia. Devuelve cómo quedó, o null si no se pudo.
  const alternarMicrofono = useCallback(async (): Promise<boolean | null> => {
    const pista = flujoRef.current?.getAudioTracks()[0];
    if (pista) {
      pista.enabled = !pista.enabled;
      setMicrofono(pista.enabled);
      return pista.enabled;
    }
    if (!(await sumar({ audio: true }))) return null;
    setMicrofono(true);
    return true;
  }, [sumar]);

  // La cámara se detiene de verdad (se apaga su luz) y se vuelve a pedir al encenderla.
  const alternarCamara = useCallback(async (): Promise<boolean | null> => {
    const actual = flujoRef.current;
    if (!actual) return null;

    const pistas = actual.getVideoTracks();
    if (pistas.length > 0) {
      pistas.forEach((pista) => {
        pista.stop();
        actual.removeTrack(pista);
      });
      setCamara(false);
      return false;
    }

    if (!(await sumar({ video: true }))) return null;
    setCamara(true);
    return true;
  }, [sumar]);

  return { estado, flujo, microfono, camara, error, pedir, omitir, detener, alternarMicrofono, alternarCamara };
}
