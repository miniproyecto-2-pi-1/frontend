// Ayudas de las pruebas e2e: ingresar, entrar a la sala y mirar lo que ve cada participante.

import { expect, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

export interface Participante {
  contexto: BrowserContext;
  pagina: Page;
  username: string;
}

export const erroresConsola: string[] = [];

export const URL_TIEMPO_REAL = process.env.E2E_URL_TIEMPO_REAL ?? "http://localhost:3001";

export function cuenta(n: number) {
  const correo = process.env[`E2E_CORREO_${n}`];
  const clave = process.env[`E2E_CLAVE_${n}`];
  if (!correo || !clave) throw new Error(`Falta E2E_CORREO_${n} o E2E_CLAVE_${n} en .env.e2e.local (ver .env.e2e.example).`);
  return { correo, clave };
}

// ---------- Ayudas ----------

// Con --use-fake-ui-for-media-stream, Chrome no muestra el selector de pantalla: entrega una pantalla falsa (16:9; la
// cámara falsa es 4:3, y así se distinguen). Lo que no se puede tocar desde una prueba se simula alrededor de
// getDisplayMedia: cancelar el selector, dejarlo abierto y el botón «Dejar de compartir» del navegador.
export interface PantallaE2E {
  siguiente: "normal" | "cancelar" | "esperar";
  elegir?: () => void; // con «esperar»: la persona por fin elige una pantalla
  pista?: MediaStreamTrack;
}
export type VentanaE2E = Window & { pantallaE2E: PantallaE2E; flujosE2E: Map<RTCPeerConnection, Set<MediaStream>>; socketsE2E: WebSocket[] };

// Anota los MediaStream que llegan por cada conexión, para contar las pistas que de verdad se están recibiendo, y los
// WebSocket abiertos, para poder cortar la conexión con el servidor de tiempo real.
export function registrarConexiones() {
  const flujos = new Map<RTCPeerConnection, Set<MediaStream>>();
  (window as unknown as VentanaE2E).flujosE2E = flujos;
  window.RTCPeerConnection = class extends RTCPeerConnection {
    constructor(configuracion?: RTCConfiguration) {
      super(configuracion);
      flujos.set(this, new Set());
      this.addEventListener("track", (e) => e.streams.forEach((flujo) => flujos.get(this)!.add(flujo)));
    }
  };
  const sockets: WebSocket[] = [];
  (window as unknown as VentanaE2E).socketsE2E = sockets;
  window.WebSocket = class extends WebSocket {
    constructor(url: string | URL, protocolos?: string | string[]) {
      super(url, protocolos);
      if (String(url).includes("socket.io")) sockets.push(this);
    }
  };
}

export function prepararPantalla() {
  const control: PantallaE2E = { siguiente: "normal" };
  (window as unknown as VentanaE2E).pantallaE2E = control;
  const original = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getDisplayMedia = async (opciones) => {
    if (control.siguiente === "cancelar") throw new DOMException("Permission denied", "NotAllowedError");
    const flujo = await original(opciones);
    if (control.siguiente === "esperar") await new Promise<void>((elegir) => (control.elegir = elegir));
    control.pista = flujo.getVideoTracks()[0];
    return flujo;
  };
}

export const alAbrirSelector = (p: Participante, siguiente: PantallaE2E["siguiente"]) =>
  p.pagina.evaluate((valor) => void ((window as unknown as VentanaE2E).pantallaE2E.siguiente = valor), siguiente);

export async function ingresar(browser: Browser, n: number): Promise<Participante> {
  const contexto = await browser.newContext({ permissions: ["camera", "microphone"] });
  await contexto.addInitScript(prepararPantalla);
  await contexto.addInitScript(registrarConexiones);
  const pagina = await contexto.newPage();
  // Errores de la consola: al final no debe haber ninguno. (Sin el texto completo: podría traer datos de la cuenta.)
  pagina.on("console", (m) => m.type() === "error" && erroresConsola.push(`Navegador ${n}: ${m.text().slice(0, 200)}`));
  pagina.on("pageerror", (e) => erroresConsola.push(`Navegador ${n}: ${e.message.slice(0, 200)}`));
  const { correo, clave } = cuenta(n);
  await pagina.goto("/ingreso");
  await pagina.getByLabel("Correo electrónico").fill(correo);
  await pagina.getByLabel("Contraseña", { exact: true }).fill(clave);
  await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
  await pagina.waitForURL("**/salas");
  return { contexto, pagina, username: "" };
}

// Entra a la sala. Con «permitir» acepta la cámara y el micrófono; si no, sigue solo con el chat.
export async function entrarASala(p: Participante, salaId: string, permitir = true) {
  await p.pagina.goto(`/salas/${salaId}`);
  const boton = permitir ? "Permitir cámara y micrófono" : "Continuar sin cámara ni micrófono";
  await p.pagina.getByRole("button", { name: boton }).click();
  // Mi propia casilla dice mi nombre: «Video de Ana (tú), …».
  const mia = p.pagina.getByRole("listitem", { name: /^Video de .+ \(tú\)/ });
  await expect(mia).toBeVisible();
  p.username = /^Video de (.+) \(tú\)/.exec((await mia.getAttribute("aria-label")) ?? "")?.[1] ?? "";
}

// Casilla de otra persona en la pantalla de «p».
export const casilla = (p: Participante, de: Participante): Locator =>
  p.pagina.getByRole("listitem", { name: new RegExp(`^Video de ${de.username}(,|$)`) });

// Videos remotos que se están reproduciendo de verdad (llegan cuadros: videoWidth > 0).
export async function videosRemotosReproduciendo(p: Participante): Promise<number> {
  return p.pagina.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLVideoElement>('li[aria-label^="Video de "] video'))
      .filter((video) => !video.closest("li")?.getAttribute("aria-label")?.includes("(tú)"))
      .filter((video) => video.videoWidth > 0 && !video.paused && video.readyState >= 2).length,
  );
}

export async function esperarVideosRemotos(p: Participante, cantidad: number) {
  await expect.poll(() => videosRemotosReproduciendo(p), { message: `${p.username} debería ver ${cantidad} videos remotos` }).toBe(cantidad);
}

// La casilla de «de» en la pantalla de «p» muestra su video reproduciéndose.
export async function esperarVideoDe(p: Participante, de: Participante) {
  await expect
    .poll(() =>
      casilla(p, de)
        .locator("video")
        .evaluateAll((videos) => videos.some((v) => (v as HTMLVideoElement).videoWidth > 0)),
    )
    .toBe(true);
}

// Ancho / alto del video principal de la casilla de «de» (la pantalla, si presenta; si no, la cámara); 0 si no hay o todavía no llegan cuadros.
export const proporcion = (p: Participante, de: Participante) =>
  casilla(p, de)
    .locator("video")
    .evaluateAll((videos) => {
      const video = videos[0] as HTMLVideoElement | undefined;
      return video?.videoHeight ? video.videoWidth / video.videoHeight : 0;
    });
export const botonCompartir = (p: Participante) => p.pagina.getByRole("button", { name: "Compartir pantalla", exact: true });
export const botonDejar = (p: Participante) => p.pagina.getByRole("button", { name: "Dejar de compartir pantalla" });

// Cámara en pequeño de quien presenta, sobre su pantalla.
export const miniatura = (tarjeta: Locator): Locator => tarjeta.locator("[data-miniatura-camara]");

// Cuántas pistas de video de «de» le llegan a «p» por su conexión, y cuántas se muestran en su casilla con imagen.
export const pistasDeVideo = (p: Participante, de: Participante): Promise<{ recibidas: number; visibles: number }> =>
  casilla(p, de).evaluate((tarjeta) => {
    const videos = [...tarjeta.querySelectorAll("video")];
    const mostradas = videos.flatMap((v) => (v.srcObject as MediaStream | null)?.getVideoTracks() ?? []);
    const conexiones = [...(window as unknown as VentanaE2E).flujosE2E.entries()].filter(([pc]) => pc.connectionState !== "closed");
    const pistas = conexiones.map(([, flujos]) => [...flujos].flatMap((f) => f.getVideoTracks())).find((lista) => mostradas.some((m) => lista.includes(m)));
    return { recibidas: new Set(pistas).size, visibles: videos.filter((v) => v.videoWidth > 0 && !v.paused).length };
  });

// «p» ve la pantalla de «de»: etiqueta, nombre accesible, primer lugar y video 16:9 que no se recorta.
export async function esperarPantallaDe(p: Participante, de: Participante) {
  await expect(casilla(p, de)).toHaveAccessibleName(/presentando su pantalla/);
  await expect(casilla(p, de)).toContainText("Presentando");
  await expect(p.pagina.getByRole("list", { name: "Personas en la sala" }).getByRole("listitem").first()).toHaveAccessibleName(new RegExp(`^Video de ${de.username},`));
  await expect.poll(() => proporcion(p, de)).toBeGreaterThan(1.6);
  // Más de 400 px de ancho: es la pantalla y no la cámara reducida (320 × 180). Se espera porque quien entra tarde puede
  // ver la cámara un instante, hasta que le llega el aviso de cuál stream es la pantalla.
  await expect.poll(() => casilla(p, de).locator("video").first().evaluate((v) => (v as HTMLVideoElement).videoWidth)).toBeGreaterThan(400);
  expect(await casilla(p, de).locator("video").first().evaluate((v) => getComputedStyle(v).objectFit)).toBe("contain");
}

// «p» ve otra vez la cámara de «de» (4:3) y ya no dice que presenta.
export async function esperarCamaraDe(p: Participante, de: Participante) {
  await expect(casilla(p, de)).not.toContainText("Presentando");
  await expect(casilla(p, de).locator("video")).toHaveCount(1);
  await expect.poll(() => proporcion(p, de)).toBeLessThan(1.5);
  await esperarVideoDe(p, de);
}

// Fila de «de» en la Lista de Participantes de «p». Sirve aunque la pestaña abierta sea la del chat.
export const fila = (p: Participante, de: Participante): Locator =>
  p.pagina.locator('ul[aria-label="Personas en línea"] > li').filter({ hasText: de.username });

// Cajas de los avisos de la sala, de arriba abajo (no incluye los que solo se anuncian).
export const cajasDeAvisos = (p: Participante) =>
  p.pagina.locator("[data-pila-avisos] [data-aviso]").evaluateAll((avisos) =>
    avisos.map((aviso) => {
      const { top, bottom, left, right } = aviso.getBoundingClientRect();
      return { top, bottom, left, right, texto: aviso.textContent ?? "" };
    }),
  );

// Un anuncio para el lector de pantalla dentro de la región aria-live de la sala.
export const anuncio = (p: Participante, texto: string): Locator => p.pagina.locator('[role="status"][aria-live="polite"] p', { hasText: texto });

// Volumen máximo de todo el audio que le llega a «p» en 2,5 segundos (el micrófono falso suena con un pitido).
export const volumenRecibido = (p: Participante): Promise<number> =>
  p.pagina.evaluate(async () => {
    const contexto = new AudioContext();
    await contexto.resume();
    const analizador = contexto.createAnalyser();
    for (const audio of document.querySelectorAll("audio")) {
      if (audio.srcObject instanceof MediaStream) contexto.createMediaStreamSource(audio.srcObject).connect(analizador);
    }
    const muestras = new Float32Array(analizador.fftSize);
    let maximo = 0;
    const fin = performance.now() + 2500;
    while (performance.now() < fin) {
      analizador.getFloatTimeDomainData(muestras);
      for (const m of muestras) maximo = Math.max(maximo, Math.abs(m));
      await new Promise((listo) => setTimeout(listo, 20));
    }
    await contexto.close();
    return maximo;
  });

// Ingresan tres cuentas y la primera crea una sala nueva, así que es la anfitriona.
export async function abrirSalaDePrueba(browser: Browser, request: APIRequestContext): Promise<{ a: Participante; b: Participante; c: Participante; salaId: string }> {
  const salud = await request.get(`${URL_TIEMPO_REAL}/health`).catch(() => null);
  if (!salud?.ok()) throw new Error(`backend-realtime no responde en ${URL_TIEMPO_REAL}/health. Levántalo antes (ver README).`);

  erroresConsola.length = 0;
  const [a, b, c] = await Promise.all([ingresar(browser, 1), ingresar(browser, 2), ingresar(browser, 3)]);

  await a.pagina.getByRole("button", { name: /Nueva sala/ }).click();
  await a.pagina.getByLabel("Nombre de la sala").fill(`E2E videollamada ${Date.now().toString(36)}`);
  await a.pagina.getByRole("button", { name: "Crear sala" }).click();
  await a.pagina.waitForURL(/\/salas\/[^/]+$/);
  return { a, b, c, salaId: decodeURIComponent(new URL(a.pagina.url()).pathname.split("/").pop() ?? "") };
}

// Elimina la sala de la prueba y cierra los navegadores (si algo falla aquí no importa: la prueba ya terminó).
export async function cerrarSalaDePrueba(a: Participante, otros: Participante[], salaId: string) {
  try {
    if (!a.pagina.url().includes(`/salas/${salaId}`)) await a.pagina.goto(`/salas/${salaId}`);
    const sinMedios = a.pagina.getByRole("button", { name: "Continuar sin cámara ni micrófono" });
    if (await sinMedios.isVisible()) await sinMedios.click();
    await a.pagina.getByRole("button", { name: /^Más acciones de la sala/ }).click();
    await a.pagina.getByRole("button", { name: "Eliminar sala", exact: true }).click();
    await a.pagina.getByRole("dialog").getByRole("button", { name: "Eliminar para todos", exact: true }).click();
    await a.pagina.waitForURL("**/salas", { timeout: 15_000 });
  } catch {
    console.warn(`No se pudo eliminar la sala de prueba ${salaId}; elimínala a mano.`);
  }
  await Promise.all([a, ...otros].map((p) => p?.contexto.close()));
}
