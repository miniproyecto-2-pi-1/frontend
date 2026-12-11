import { useEffect, useRef, type ReactNode } from "react";
import { soltarAudio, tomarAudio } from "../../utils/audio";

// Etiqueta del nombre con barras que se mueven con la voz de esa persona y borde morado mientras habla. El sonido solo se mide en el navegador:
// no se graba, no se envía y no se reproduce (así no hay eco). Es un apoyo visual, por eso no se anuncia.
const BARRAS = [0.6, 1, 0.8, 0.5]; // cuánto crece cada una frente al volumen
const UMBRAL = 0.08; // por debajo de este volumen se considera silencio
const ESPERA = 350; // el borde no parpadea entre una palabra y otra

export function IndicadorVoz({ flujo, className, children }: { flujo: MediaStream; className: string; children: ReactNode }) {
  const barras = useRef<HTMLSpanElement>(null);
  const borde = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (flujo.getAudioTracks().length === 0) return;
    const audio = tomarAudio();
    const analizador = audio.createAnalyser();
    analizador.fftSize = 512;
    const fuente = audio.createMediaStreamSource(flujo);
    fuente.connect(analizador);
    const muestras = new Uint8Array(analizador.fftSize);

    let cuadro = 0;
    let ultimaVoz = -ESPERA;
    const medir = (ahora: number) => {
      analizador.getByteTimeDomainData(muestras);
      const suma = muestras.reduce((total, valor) => total + ((valor - 128) / 128) ** 2, 0);
      const volumen = Math.min(1, Math.sqrt(suma / muestras.length) * 4);
      if (volumen > UMBRAL) ultimaVoz = ahora;

      Array.from(barras.current?.children ?? []).forEach((barra, i) => {
        (barra as HTMLElement).style.height = `${3 + Math.round(volumen * BARRAS[i] * 11)}px`;
      });
      if (borde.current) borde.current.style.opacity = ahora - ultimaVoz < ESPERA ? "1" : "0";

      cuadro = requestAnimationFrame(medir);
    };
    cuadro = requestAnimationFrame(medir);

    return () => {
      cancelAnimationFrame(cuadro);
      fuente.disconnect();
      soltarAudio();
    };
  }, [flujo]);

  return (
    <>
      <span ref={borde} aria-hidden="true" data-voz className="pointer-events-none absolute inset-0 rounded-xl border-[3px] border-principal opacity-0 transition-opacity" />
      <span className={`${className} flex items-center gap-2`}>
        <span ref={barras} aria-hidden="true" className="flex h-3.5 shrink-0 items-center gap-0.5 @max-[130px]:hidden">
          {BARRAS.map((_, i) => (
            <span key={i} className="w-[3px] rounded-full bg-[#c4b1ff]" style={{ height: 3 }} />
          ))}
        </span>
        {children}
      </span>
    </>
  );
}
