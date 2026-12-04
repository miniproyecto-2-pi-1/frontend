// Prueba de punta a punta de la videollamada (US-12) con tres navegadores (contextos) de Chrome con cámara y
// micrófono falsos. Usa el frontend, backend-realtime y backend-api de verdad, y tres cuentas de prueba
// (.env.e2e.local). Ver «Pruebas e2e» en el README.

import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

interface Participante {
  contexto: BrowserContext;
  pagina: Page;
  username: string;
}

const URL_TIEMPO_REAL = process.env.E2E_URL_TIEMPO_REAL ?? "http://localhost:3001";

function cuenta(n: number) {
  const correo = process.env[`E2E_CORREO_${n}`];
  const clave = process.env[`E2E_CLAVE_${n}`];
  if (!correo || !clave) throw new Error(`Falta E2E_CORREO_${n} o E2E_CLAVE_${n} en .env.e2e.local (ver .env.e2e.example).`);
  return { correo, clave };
}

// ---------- Ayudas ----------

async function ingresar(browser: Browser, n: number): Promise<Participante> {
  const contexto = await browser.newContext({ permissions: ["camera", "microphone"] });
  const pagina = await contexto.newPage();
  const { correo, clave } = cuenta(n);
  await pagina.goto("/ingreso");
  await pagina.getByLabel("Correo electrónico").fill(correo);
  await pagina.getByLabel("Contraseña", { exact: true }).fill(clave);
  await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
  await pagina.waitForURL("**/salas");
  return { contexto, pagina, username: "" };
}

// Entra a la sala. Con «permitir» acepta la cámara y el micrófono; si no, sigue solo con el chat.
async function entrarASala(p: Participante, salaId: string, permitir = true) {
  await p.pagina.goto(`/salas/${salaId}`);
  const boton = permitir ? "Permitir cámara y micrófono" : "Continuar sin cámara ni micrófono";
  await p.pagina.getByRole("button", { name: boton }).click();
  // Mi propia casilla dice mi nombre: «Video de Ana (tú), …».
  const mia = p.pagina.getByRole("listitem", { name: /^Video de .+ \(tú\)/ });
  await expect(mia).toBeVisible();
  p.username = /^Video de (.+) \(tú\)/.exec((await mia.getAttribute("aria-label")) ?? "")?.[1] ?? "";
}

// Casilla de otra persona en la pantalla de «p».
const casilla = (p: Participante, de: Participante): Locator =>
  p.pagina.getByRole("listitem", { name: new RegExp(`^Video de ${de.username}(,|$)`) });

// Videos remotos que se están reproduciendo de verdad (llegan cuadros: videoWidth > 0).
async function videosRemotosReproduciendo(p: Participante): Promise<number> {
  return p.pagina.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLVideoElement>('li[aria-label^="Video de "] video'))
      .filter((video) => !video.closest("li")?.getAttribute("aria-label")?.includes("(tú)"))
      .filter((video) => video.videoWidth > 0 && !video.paused && video.readyState >= 2).length,
  );
}

async function esperarVideosRemotos(p: Participante, cantidad: number) {
  await expect.poll(() => videosRemotosReproduciendo(p), { message: `${p.username} debería ver ${cantidad} videos remotos` }).toBe(cantidad);
}

// La casilla de «de» en la pantalla de «p» muestra su video reproduciéndose.
async function esperarVideoDe(p: Participante, de: Participante) {
  await expect
    .poll(() =>
      casilla(p, de)
        .locator("video")
        .evaluateAll((videos) => videos.some((v) => (v as HTMLVideoElement).videoWidth > 0)),
    )
    .toBe(true);
}

// ---------- Prueba ----------

test.describe.serial("Videollamada entre tres navegadores (US-12)", () => {
  let a: Participante;
  let b: Participante;
  let c: Participante;
  let salaId = "";

  test.beforeAll(async ({ browser, request }) => {
    const salud = await request.get(`${URL_TIEMPO_REAL}/health`).catch(() => null);
    if (!salud?.ok()) throw new Error(`backend-realtime no responde en ${URL_TIEMPO_REAL}/health. Levántalo antes (ver README).`);

    [a, b, c] = await Promise.all([ingresar(browser, 1), ingresar(browser, 2), ingresar(browser, 3)]);

    // A crea una sala nueva para la prueba.
    await a.pagina.getByRole("button", { name: /Nueva sala/ }).click();
    await a.pagina.getByLabel("Nombre de la sala").fill(`E2E videollamada ${Date.now().toString(36)}`);
    await a.pagina.getByRole("button", { name: "Crear sala" }).click();
    await a.pagina.waitForURL(/\/salas\/[^/]+$/);
    salaId = decodeURIComponent(new URL(a.pagina.url()).pathname.split("/").pop() ?? "");
  });

  test.afterAll(async () => {
    // Se elimina la sala de la prueba (si algo falla aquí no importa: la prueba ya terminó).
    try {
      if (!a.pagina.url().includes(`/salas/${salaId}`)) await a.pagina.goto(`/salas/${salaId}`);
      const sinMedios = a.pagina.getByRole("button", { name: "Continuar sin cámara ni micrófono" });
      if (await sinMedios.isVisible()) await sinMedios.click();
      await a.pagina.getByRole("button", { name: /^Más acciones de la sala/ }).click();
      await a.pagina.getByRole("button", { name: "Eliminar sala", exact: true }).click();
      await a.pagina.getByRole("dialog").getByRole("button", { name: "Eliminar sala", exact: true }).click();
      await a.pagina.waitForURL("**/salas", { timeout: 15_000 });
    } catch {
      console.warn(`No se pudo eliminar la sala de prueba ${salaId}; elimínala a mano.`);
    }
    await Promise.all([a, b, c].map((p) => p?.contexto.close()));
  });

  test("1. tres navegadores entran a la sala y cada uno ve dos videos remotos reproduciéndose", async () => {
    await entrarASala(a, salaId);
    await entrarASala(b, salaId);
    await entrarASala(c, salaId);

    await Promise.all([a, b, c].map((p) => esperarVideosRemotos(p, 2)));
    // Los videos no se deforman.
    const ajuste = await a.pagina.locator('li[aria-label^="Video de "] video').first().evaluate((v) => getComputedStyle(v).objectFit);
    expect(["cover", "contain"]).toContain(ajuste);
  });

  test("3. al apagar la cámara los demás ven el avatar, y al encenderla otra vez el video", async () => {
    await b.pagina.getByRole("button", { name: "Apagar cámara" }).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).toHaveAccessibleName(/cámara apagada/);
      await expect(casilla(p, b).locator("video")).toHaveCount(0);
      await expect(casilla(p, b)).toContainText("cámara apagada");
    }

    await b.pagina.getByRole("button", { name: "Encender cámara" }).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).toHaveAccessibleName(/cámara encendida/);
      await esperarVideoDe(p, b);
    }
  });

  test("4. al silenciar el micrófono los demás ven el estado", async () => {
    await b.pagina.getByRole("button", { name: "Apagar micrófono" }).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).toHaveAccessibleName(/micrófono apagado/);
      await expect(casilla(p, b)).toContainText("sin micrófono");
    }
    await b.pagina.getByRole("button", { name: "Encender micrófono" }).click();
    for (const p of [a, c]) await expect(casilla(p, b)).toHaveAccessibleName(/micrófono encendido/);
  });

  test("5. quien sale desaparece para los otros dos", async () => {
    await c.pagina.getByRole("link", { name: "Salir de la sala" }).click();
    await c.pagina.waitForURL("**/salas");

    for (const p of [a, b]) {
      // El aviso se anuncia sin mover el foco y dura 5 segundos: se revisa primero.
      await expect(p.pagina.getByRole("status").filter({ hasText: `${c.username} salió de la sala` })).toBeVisible();
    }
    for (const p of [a, b]) {
      await expect(casilla(p, c)).toHaveCount(0);
      await esperarVideosRemotos(p, 1);
    }
  });

  test("2. quien entra sin permiso de cámara ni micrófono igual ve y oye a los otros dos", async () => {
    // El navegador de C bloquea la cámara y el micrófono (como si la persona hubiera dicho «Bloquear»).
    await c.pagina.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permiso denegado", "NotAllowedError"));
    });
    await c.pagina.goto(`/salas/${salaId}`);
    await c.pagina.getByRole("button", { name: "Permitir cámara y micrófono" }).click();
    // Se explica cómo habilitarlo y se puede seguir con el chat.
    await expect(c.pagina.getByRole("dialog", { name: "No pudimos usar tu cámara ni tu micrófono" })).toBeVisible();
    await c.pagina.getByRole("button", { name: "Seguir solo con el chat" }).click();
    await expect(c.pagina.getByText("Tu cámara y tu micrófono están bloqueados. Los demás no te ven ni te escuchan, pero puedes usar el chat.")).toBeVisible();

    // Aun así ve los videos de A y B, y recibe su audio.
    await esperarVideosRemotos(c, 2);
    const pistasDeAudio = await c.pagina.evaluate(() =>
      Array.from(document.querySelectorAll("audio")).reduce((total, audio) => total + ((audio.srcObject as MediaStream | null)?.getAudioTracks().length ?? 0), 0),
    );
    expect(pistasDeAudio).toBe(2);

    // A y B lo ven en la videollamada, con la cámara y el micrófono apagados.
    for (const p of [a, b]) {
      await expect(casilla(p, c)).toHaveAccessibleName(/cámara apagada, micrófono apagado/);
      await expect(casilla(p, c)).toContainText("cámara apagada · sin micrófono");
    }
  });
});
