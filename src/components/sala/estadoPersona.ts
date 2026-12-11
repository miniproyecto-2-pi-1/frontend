import type { ParRemoto } from "../../hooks/useVideollamada";
import type { Persona } from "../../tipos";

// Cámara y micrófono de quien usa la pantalla.
export interface MediosPropios {
  flujo: MediaStream | null;
  camara: boolean;
  microfono: boolean;
  encendiendo: boolean;
  pantalla: MediaStream | null; // la pantalla que comparto (US-14)
}

// Una persona puede tener la sala abierta en varias pestañas, y cada pestaña es un participante de video distinto.
// Como se muestra una sola vez por persona, se elige la pestaña que comparte su pantalla, la que tiene cámara o, si
// no hay, la más reciente.
export function pestanaVisible(remotos: ParRemoto[], uid: string): ParRemoto | undefined {
  const suyas = remotos.filter((r) => r.uid === uid).sort((a, b) => b.orden - a.orden);
  return suyas.find((r) => r.pantalla) ?? suyas.find((r) => r.camara && r.flujo?.getVideoTracks().length) ?? suyas[0];
}

export interface EstadoPersona {
  // Cámara y micrófono, o undefined si no se sabe: no está en la videollamada, o yo todavía no estoy.
  medios?: { camara: boolean; microfono: boolean };
  presentando: boolean;
  soloChat: boolean; // está en la sala, pero no en la videollamada
}

// Estado de una persona (US-13): el mío lo sé; el de los demás llega por la videollamada. Lo usan el mosaico y la
// lista de participantes, para que siempre digan lo mismo.
export function estadoPersona(
  persona: Persona,
  { miUid, medios, remotos, enVideollamada }: { miUid: string; medios?: MediosPropios; remotos: ParRemoto[]; enVideollamada: boolean },
): EstadoPersona {
  const presentando = remotos.some((r) => r.uid === persona.uid && r.pantalla);
  if (persona.uid === miUid) return { medios, presentando: presentando || Boolean(medios?.pantalla), soloChat: false };
  const remoto = pestanaVisible(remotos, persona.uid);
  return { medios: remoto, presentando, soloChat: !remoto && enVideollamada };
}
