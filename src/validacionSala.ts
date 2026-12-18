// Reglas del código (ID) de una sala, iguales a las que usa la API: 8 letras y números, con un guion
// en medio (por ejemplo K7P2-91XQ). Se aceptan minúsculas, el guion opcional y espacios al inicio o al final.

// Enlace directo a una sala: quien lo abre entra sin copiar ni pegar el código (si no tiene sesión, la inicia y vuelve a la sala).
export function enlaceDeSala(id: string): string {
  return `${window.location.origin}/salas/${encodeURIComponent(id)}`;
}

export const EJEMPLO_ID = "K7P2-91XQ";

export type ResultadoCodigo = { ok: true; id: string } | { ok: false; error: string };

// Mientras se escribe: deja solo letras y números, en mayúscula, y pone el guion solo después de los 4 primeros.
// Así no hace falta buscar el guion en el teclado, y un código pegado con espacios o con otro tipo de guion también sirve.
export function formatearCodigoSala(texto: string): string {
  const letras = texto.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return letras.length > 4 ? `${letras.slice(0, 4)}-${letras.slice(4)}` : letras;
}

export function validarCodigoSala(texto: string): ResultadoCodigo {
  const limpio = texto.trim().toUpperCase();
  if (!limpio) return { ok: false, error: "Escribe el código de la sala." };

  // Un código pegado con espacios en medio o con otro tipo de guion (–, —) también se entiende.
  const coincide = limpio.replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, "").match(/^([A-Z0-9]{4})-?([A-Z0-9]{4})$/);
  if (!coincide) {
    return { ok: false, error: `Revisa el código: son 8 letras y números, por ejemplo ${EJEMPLO_ID}.` };
  }
  return { ok: true, id: `${coincide[1]}-${coincide[2]}` };
}

// True si el texto tiene espacios sobrantes al inicio o al final (se avisa que se quitan).
export function tieneEspaciosSobrantes(texto: string): boolean {
  return texto.length > 0 && texto !== texto.trim();
}
