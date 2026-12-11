import { useEffect, useRef, useState } from "react";
import type { ParRemoto } from "../../hooks/useVideollamada";

// Reproduce el audio de cada persona de la videollamada (el mío nunca: así no hay eco).
// Va aparte de las casillas para que se oiga a todos, incluso a una segunda pestaña de la misma persona.
// Si el navegador no deja reproducir con sonido hasta que la persona toque algo, aparece «Activar sonido».
export function SonidoRemoto({
  remotos,
  silenciado = false,
  volumenes = {},
}: {
  remotos: ParRemoto[];
  silenciado?: boolean; // todos
  volumenes?: Record<string, number>; // por persona (uid), de 0 a 1; si no está, 1
}) {
  const audios = useRef(new Map<string, HTMLAudioElement>());
  const [bloqueado, setBloqueado] = useState(false);

  const conAudio = remotos.filter((r) => r.flujo && r.flujo.getAudioTracks().length > 0);

  // Intenta reproducir; si el navegador lo bloquea (NotAllowedError) se muestra el botón.
  const reproducir = (audio: HTMLAudioElement) =>
    audio.play().then(
      () => setBloqueado(false),
      (error: unknown) => {
        if (error instanceof DOMException && error.name === "NotAllowedError") setBloqueado(true);
      },
    );

  useEffect(() => {
    for (const remoto of conAudio) {
      const audio = audios.current.get(remoto.socketId);
      if (audio) audio.volume = volumenes[remoto.uid] ?? 1;
      if (audio && audio.srcObject !== remoto.flujo) {
        audio.srcObject = remoto.flujo;
        void reproducir(audio);
      }
    }
  });

  return (
    <>
      {conAudio.map((remoto) => (
        <audio
          key={remoto.socketId}
          autoPlay
          // En iPhone el volumen no se puede cambiar, pero silenciar sí funciona.
          muted={silenciado || volumenes[remoto.uid] === 0}
          ref={(elemento) => {
            if (elemento) audios.current.set(remoto.socketId, elemento);
            else audios.current.delete(remoto.socketId);
          }}
        />
      ))}
      {bloqueado && (
        <button
          type="button"
          onClick={() => audios.current.forEach((audio) => void reproducir(audio))}
          className="absolute left-1/2 top-3 z-20 inline-flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-2xl bg-principal px-4 text-sm font-bold text-white shadow-lg hover:bg-enlace"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5 6 9H2v6h4l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
          </svg>
          Activar sonido
        </button>
      )}
    </>
  );
}
