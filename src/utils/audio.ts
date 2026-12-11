// Un solo AudioContext para medir el volumen de todas las voces: el navegador limita cuántos se pueden abrir.
let contexto: AudioContext | null = null;
let usos = 0;

export function tomarAudio(): AudioContext {
  usos += 1;
  contexto ??= new AudioContext();
  void contexto.resume().catch(() => undefined);
  return contexto;
}

export function soltarAudio() {
  usos -= 1;
  if (usos > 0) return;
  void contexto?.close().catch(() => undefined);
  contexto = null;
}
