// Contrato de la API de usuarios (TS-01). La API identifica al usuario por su idToken de Firebase,
// así que el uid y el correo nunca se envían en el cuerpo: salen del token.

// Perfil que devuelve GET /api/v1/users/me (y los POST que crean o completan el perfil).
export interface Usuario {
  uid: string;
  nombres: string;
  apellidos: string;
  username: string;
  correo: string;
  avatar: number; // índice del color del avatar (0 a 5)
}

// Cuerpo de POST /api/v1/users: registro manual, justo después de crear la cuenta en Firebase.
export interface DatosRegistro {
  nombres: string;
  apellidos: string;
  username: string;
  avatar: number;
}

// Cuerpo de POST /api/v1/users/me/username: completar el perfil tras ingresar con Google (US-02).
// Nombres y apellidos llegan prellenados con el displayName de Google, pero la persona puede editarlos.
export interface DatosUsername {
  username: string;
  nombres: string;
  apellidos: string;
  avatar: number;
}

export const PATRON_USERNAME = /^[A-Za-z0-9_]{3,20}$/;
export const TOTAL_AVATARES = 6;

// ---- Salas y chat (Sprint 3) ----

// Sala tal como la devuelve la API (GET/POST/PATCH /api/v1/rooms).
export interface SalaDatos {
  id: string;
  nombre: string;
  creadaEn?: string;
  esAdministrador?: boolean;
  anfitrionUid: string;
  mensajeFijado?: MensajeFijado;
}

// Persona conectada a una sala (evento «presencia» del servidor de tiempo real).
export interface Persona {
  uid: string;
  username: string;
  avatar: number;
}

// Mensaje del chat (evento «mensaje» y respuesta de GET /api/v1/rooms/:id/messages).
// Lo que se guarda de un mensaje al responderle: quién lo escribió y el inicio de su texto.
export interface CitaMensaje {
  id: string;
  uid: string;
  username: string;
  texto: string;
}

// Mensaje que el anfitrión fijó arriba del chat.
export interface MensajeFijado extends CitaMensaje {
  creadoEn: string;
}

export interface Mensaje {
  id: string;
  uid: string;
  username: string;
  texto: string;
  creadoEn: string; // fecha ISO
  respondeA?: CitaMensaje; // solo si responde a otro mensaje
}

export const MAXIMO_MENSAJE = 1000;

// ---- Videollamada (Sprint 4: TS-03 y US-12) ----

// Participante de la videollamada, tal como lo envía backend-realtime. Cada pestaña es un par distinto:
// se identifica por su socketId, no por el uid (una persona puede tener la sala abierta en dos pestañas).
export interface ParVideo {
  socketId: string;
  uid: string;
  username: string;
  avatar: number;
  camara: boolean;
  microfono: boolean;
  pantalla: boolean; // está compartiendo su pantalla (US-14)
}
