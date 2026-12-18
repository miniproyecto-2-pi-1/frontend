import { useCallback, useEffect, useRef, useState } from "react";
import { ERROR_GENERAL, type ClienteSala, type EstadoModeracion, type EventoSala, type Reaccion } from "../tiempoReal";
import type { Persona } from "../tipos";
import type { AvisoPresencia } from "./useSalaPersonas";

// Manos levantadas, reacciones y moderación de la sala. Contrato: README de backend-realtime, «Participar y moderar».

export const REACCIONES = [
  { emoji: "👍", nombre: "me gusta" },
  { emoji: "👏", nombre: "aplausos" },
  { emoji: "❤️", nombre: "me encanta" },
  { emoji: "😂", nombre: "risa" },
  { emoji: "😮", nombre: "sorpresa" },
  { emoji: "🎉", nombre: "celebración" },
];

export type ReaccionVisible = Reaccion & { id: number };

const DURACION_AVISO_MS = 5000;
const DURACION_REACCION_MS = 2800; // igual que la animación «reaccion» de index.css
// Los avisos de la sala se muestran en una sola lista: estos empiezan lejos para no repetir el id de los otros.
const PRIMER_ID = 1_000_000;

export function useParticipacion(cliente: ClienteSala | null, roomId: string, personas: Persona[], miUid: string) {
  const [manos, setManos] = useState<string[]>([]); // uids, en orden de llegada
  const [reacciones, setReacciones] = useState<ReaccionVisible[]>([]);
  const [moderacion, setModeracion] = useState<EstadoModeracion | null>(null); // solo le llega al anfitrión
  const [avisos, setAvisos] = useState<AvisoPresencia[]>([]);
  const personasRef = useRef(personas);
  personasRef.current = personas;
  const contador = useRef(PRIMER_ID);
  const temporizadores = useRef(new Set<ReturnType<typeof setTimeout>>());

  const despues = useCallback((ms: number, accion: () => void) => {
    const temporizador = setTimeout(() => {
      temporizadores.current.delete(temporizador);
      accion();
    }, ms);
    temporizadores.current.add(temporizador);
  }, []);

  const avisar = useCallback(
    (texto: string, tipo: AvisoPresencia["tipo"]) => {
      const id = ++contador.current;
      setAvisos((lista) => [...lista, { id, texto, tipo, momento: Date.now() }]);
      despues(DURACION_AVISO_MS, () => setAvisos((lista) => lista.filter((a) => a.id !== id)));
    },
    [despues],
  );

  useEffect(() => {
    setManos([]);
    setReacciones([]);
    setModeracion(null);
    setAvisos([]);
    if (!cliente) return;

    let manosAntes: string[] | null = null; // la primera lista es la que había al entrar: no se avisa
    let esperandoAntes: string[] = [];

    const quitar = [
      cliente.alManos((lista) => {
        for (const uid of manosAntes ? lista.filter((u) => u !== miUid && !manosAntes!.includes(u)) : []) {
          const nombre = personasRef.current.find((p) => p.uid === uid)?.username;
          if (nombre) avisar(`${nombre} levantó la mano`, "mano");
        }
        manosAntes = lista;
        setManos(lista);
      }),
      cliente.alReaccion((reaccion) => {
        const id = ++contador.current;
        // Una por persona: si reacciona otra vez, se ve la última.
        setReacciones((lista) => [...lista.filter((r) => r.uid !== reaccion.uid), { ...reaccion, id }]);
        despues(DURACION_REACCION_MS, () => setReacciones((lista) => lista.filter((r) => r.id !== id)));
        const nombre = REACCIONES.find((r) => r.emoji === reaccion.emoji)?.nombre;
        if (reaccion.uid !== miUid && nombre) avisar(`${reaccion.username} reaccionó: ${nombre}`, "anuncio");
      }),
      cliente.alModeracion((estado) => {
        for (const p of estado.esperando) {
          if (!esperandoAntes.includes(p.uid)) avisar(`${p.username} quiere entrar a la sala`, "anuncio");
        }
        esperandoAntes = estado.esperando.map((p) => p.uid);
        setModeracion(estado);
      }),
    ];
    const pendientes = temporizadores.current;
    return () => {
      quitar.forEach((q) => q());
      pendientes.forEach(clearTimeout);
      pendientes.clear();
    };
  }, [cliente, miUid, avisar, despues]);

  // Envía una acción. Si no se puede, muestra el motivo que dio el servidor y devuelve false.
  const enviar = useCallback(
    async (evento: EventoSala, datos: object = {}): Promise<boolean> => {
      if (!cliente) return false;
      try {
        await cliente.enviarAccion(roomId, evento, datos);
        return true;
      } catch (error) {
        avisar(error instanceof Error ? error.message : ERROR_GENERAL, "error");
        return false;
      }
    },
    [cliente, roomId, avisar],
  );

  return { manos, reacciones, moderacion, avisos, avisar, enviar };
}
