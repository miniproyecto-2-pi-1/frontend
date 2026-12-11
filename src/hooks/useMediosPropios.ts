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

export type TipoDispositivo = "video" | "audio";

const nombreError = (e: unknown) => (e instanceof DOMException ? e.name : "");
const esBloqueo = (e: unknown) => nombreError(e) === "NotAllowedError" || nombreError(e) === "SecurityError";

function mensajeFallo(e: unknown): string {
  if (nombreError(e) === "NotFoundError") return "No encontramos una cámara ni un micrófono en este equipo.";
  if (nombreError(e) === "NotReadableError") return "Otra aplicación está usando tu cámara o tu micrófono. Ciérrala e inténtalo de nuevo.";
  return "No pudimos encender tu cámara ni tu micrófono. Inténtalo de nuevo.";
}

// Pide los dos. Si falta uno de los dispositivos, se queda con el que sí funcione.
async function pedirDispositivos(video: MediaTrackConstraints | true, audio: MediaTrackConstraints | true): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio });
  } catch (error) {
    if (esBloqueo(error)) throw error;
    for (const restriccion of [{ audio }, { video }]) {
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
  // Cámara y micrófono elegidos en «Cámara y micrófono». Con «ideal», si ya no está conectado se usa otro.
  const elegidos = useRef<Partial<Record<TipoDispositivo, string>>>({});
  const preferido = (tipo: TipoDispositivo) => {
    const id = elegidos.current[tipo];
    return id ? { deviceId: { ideal: id } } : (true as const);
  };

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
      const nuevo = await pedirDispositivos(preferido("video"), preferido("audio"));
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

  // Salí de la sala sin cambiar de página (me sacaron): se apaga todo y, si vuelvo a entrar, se pregunta otra vez.
  const reiniciar = useCallback(() => {
    detener();
    setEstado("preguntando");
  }, [detener]);

  // Silencia el micrófono si estaba encendido. Devuelve false si no había nada que silenciar.
  const silenciar = useCallback((): boolean => {
    const pista = flujoRef.current?.getAudioTracks()[0];
    if (!pista?.enabled) return false;
    pista.enabled = false;
    setMicrofono(false);
    return true;
  }, []);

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
    if (!(await sumar({ audio: preferido("audio") }))) return null;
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

    if (!(await sumar({ video: preferido("video") }))) return null;
    setCamara(true);
    return true;
  }, [sumar]);

  // Dispositivo en uso, o el elegido si ahora está apagado.
  const dispositivoActual = (tipo: TipoDispositivo) =>
    flujoRef.current?.getTracks().find((p) => p.kind === tipo)?.getSettings().deviceId ?? elegidos.current[tipo];

  // Cambia de cámara o de micrófono sin salir de la videollamada. Devuelve false si no se pudo.
  const cambiarDispositivo = useCallback(
    async (tipo: TipoDispositivo, id: string): Promise<boolean> => {
      const anterior = flujoRef.current?.getTracks().find((p) => p.kind === tipo);
      if (!anterior) {
        elegidos.current[tipo] = id; // está apagado: se usará al encenderlo
        return true;
      }
      if (encendiendo.current) return false;
      encendiendo.current = true;
      const miTurno = turno.current;
      const abrir = () => navigator.mediaDevices.getUserMedia({ [tipo]: { deviceId: { exact: id } } });
      try {
        const nuevo = await abrir().catch((e: unknown) => {
          // Muchos celulares no abren dos cámaras a la vez: se suelta la actual y se intenta de nuevo.
          if (nombreError(e) !== "NotReadableError" && nombreError(e) !== "AbortError") throw e;
          anterior.stop();
          return abrir();
        });
        const pista = nuevo.getTracks()[0];
        // Mientras se abría, salió de la sala o apagó la cámara: el nuevo no debe quedar encendido.
        if (miTurno !== turno.current || !flujoRef.current?.getTracks().includes(anterior)) {
          apagar(nuevo);
          return miTurno === turno.current;
        }
        elegidos.current[tipo] = id;
        pista.enabled = anterior.enabled; // si estaba silenciado, sigue silenciado
        vigilar(pista);
        anterior.stop();
        // Un MediaStream nuevo: así la videollamada y tu video se enteran del cambio.
        const otras = flujoRef.current.getTracks().filter((p) => p !== anterior);
        flujoRef.current = new MediaStream([...otras, pista]);
        setFlujo(flujoRef.current);
        return true;
      } catch {
        // Si hubo que soltar el anterior y el nuevo no abrió, queda apagado de verdad.
        if (miTurno === turno.current && anterior.readyState === "ended") {
          flujoRef.current?.removeTrack(anterior);
          (tipo === "video" ? setCamara : setMicrofono)(false);
        }
        return false;
      } finally {
        encendiendo.current = false;
      }
    },
    [vigilar],
  );

  return { reiniciar, silenciar, dispositivoActual, cambiarDispositivo, estado, flujo, microfono, camara, error, pedir, omitir, detener, alternarMicrofono, alternarCamara };
}
