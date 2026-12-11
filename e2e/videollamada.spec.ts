// Prueba de punta a punta de la videollamada (US-12), los estados de cámara y micrófono (US-13) y compartir pantalla
// (US-14), con tres navegadores (contextos) de Chrome con cámara y micrófono falsos. Usa el frontend, backend-realtime y
// backend-api de verdad, y tres cuentas de prueba (.env.e2e.local). Ver «Pruebas e2e» en el README.

import { expect, test } from "@playwright/test";
import {
  type Participante,
  type VentanaE2E,
  abrirSalaDePrueba,
  alAbrirSelector,
  anuncio,
  botonCompartir,
  botonDejar,
  casilla,
  cerrarSalaDePrueba,
  entrarASala,
  erroresConsola,
  esperarCamaraDe,
  esperarPantallaDe,
  esperarVideoDe,
  esperarVideosRemotos,
  fila,
  volumenRecibido,
} from "./ayudas";

test.describe.serial("Videollamada entre tres navegadores (US-12, US-13, US-14)", () => {
  let a: Participante;
  let b: Participante;
  let c: Participante;
  let salaId = "";

  test.beforeAll(async ({ browser, request }) => {
    ({ a, b, c, salaId } = await abrirSalaDePrueba(browser, request));
  });

  test.afterAll(async () => {
    await cerrarSalaDePrueba(a, [b, c], salaId);
  });

  test("1. tres navegadores entran a la sala y cada uno ve dos videos remotos reproduciéndose", async () => {
    await entrarASala(a, salaId);
    await entrarASala(b, salaId);
    await entrarASala(c, salaId);

    await Promise.all([a, b, c].map((p) => esperarVideosRemotos(p, 2)));
    // Las cámaras llenan su casilla, sin franjas y sin deformarse.
    const ajustes = await a.pagina.locator('li[aria-label^="Video de "] video').evaluateAll((videos) => videos.map((v) => getComputedStyle(v).objectFit));
    expect(ajustes).toEqual(["cover", "cover", "cover"]);

    // Con tres personas, la tercera casilla queda centrada.
    const caja = (n: number) => a.pagina.locator('li[aria-label^="Video de "]').nth(n).boundingBox();
    const [primera, segunda, tercera] = [await caja(0), await caja(1), await caja(2)];
    const centro = (primera!.x + segunda!.x + segunda!.width) / 2;
    expect(Math.abs(tercera!.x + tercera!.width / 2 - centro)).toBeLessThan(2);
    expect(Math.abs(tercera!.width - primera!.width)).toBeLessThan(2);
  });

  test("3. al apagar la cámara los demás ven el avatar, y al encenderla otra vez el video", async () => {
    await b.pagina.getByRole("button", { name: "Apagar cámara" }).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).toHaveAccessibleName(/cámara apagada/);
      await expect(casilla(p, b).locator("video")).toHaveCount(0);
      await expect(casilla(p, b)).toContainText("cámara apagada");
      await expect(casilla(p, b).getByTitle("Cámara apagada")).toBeVisible();
      await expect(fila(p, b)).toContainText("Cámara apagada");
      await expect(anuncio(p, `${b.username} apagó su cámara`)).toHaveCount(1);
    }
    await expect(anuncio(b, "apagó su cámara")).toHaveCount(0); // los propios no se anuncian así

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
      await expect(casilla(p, b).getByTitle("Micrófono apagado")).toBeVisible();
      await expect(fila(p, b)).toContainText("Micrófono apagado");
      await expect(anuncio(p, `${b.username} apagó su micrófono`)).toHaveCount(1);
    }
    // Y de verdad deja de oírse: con A y B en silencio, a C no le llega sonido.
    await a.pagina.getByRole("button", { name: "Apagar micrófono" }).click();
    await expect(casilla(c, a)).toHaveAccessibleName(/micrófono apagado/);
    await c.pagina.waitForTimeout(500);
    expect(await volumenRecibido(c)).toBeLessThan(0.01);
    await a.pagina.getByRole("button", { name: "Encender micrófono" }).click();
    await expect(casilla(c, a)).toHaveAccessibleName(/micrófono encendido/);
    expect(await volumenRecibido(c)).toBeGreaterThan(0.01);

    await b.pagina.getByRole("button", { name: "Encender micrófono" }).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).toHaveAccessibleName(/micrófono encendido/);
      await expect(fila(p, b)).toContainText("Micrófono encendido");
    }
  });

  test("6. al compartir la pantalla los otros dos la ven en lugar de la cámara", async () => {
    await b.pagina.getByRole("button", { name: "Compartir pantalla", exact: true }).click();
    for (const p of [a, c]) {
      // Se anuncia sin mover el foco y queda un aviso fijo.
      await expect(p.pagina.getByRole("status").filter({ hasText: `${b.username} empezó a presentar` })).toBeVisible();
      await expect(p.pagina.getByText(`${b.username} está presentando su pantalla`, { exact: true })).toBeVisible();
    }
    for (const p of [a, c]) await esperarPantallaDe(p, b);

    // El botón cambia sin perder el foco, y mi propia pantalla no va en espejo.
    await expect(botonDejar(b)).toBeFocused();
    await expect(botonDejar(b)).toHaveAttribute("aria-pressed", "true");
    const propia = b.pagina.getByRole("listitem", { name: /\(tú\), presentando su pantalla/ }).locator("video");
    expect(await propia.evaluate((v) => getComputedStyle(v).scale)).toBe("none");

    // A los demás se les dice quién comparte, también en la Lista de Participantes.
    for (const p of [a, c]) {
      await expect(fila(p, b)).toContainText("Presentando su pantalla");
      await expect(botonCompartir(p)).toHaveAttribute("aria-disabled", "true");
      await expect(botonCompartir(p)).toHaveAccessibleDescription(`${b.username} está presentando su pantalla. Espera a que termine.`);
    }
  });

  test("7. apagar la cámara mientras comparte no quita la pantalla; al detener se aplica el estado de la cámara", async () => {
    await b.pagina.getByRole("button", { name: "Apagar cámara" }).click();
    await expect(casilla(a, b)).toHaveAccessibleName(/presentando su pantalla, cámara apagada/);
    await esperarPantallaDe(a, b);

    await botonDejar(b).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).not.toContainText("Presentando");
      await expect(casilla(p, b).locator("video")).toHaveCount(0); // cámara apagada: avatar
    }
    await b.pagina.getByRole("button", { name: "Encender cámara" }).click();
    for (const p of [a, c]) await esperarCamaraDe(p, b);
  });

  test("8. al detener desde la aplicación o desde el navegador vuelve la cámara", async () => {
    await botonCompartir(b).click();
    for (const p of [a, c]) await esperarPantallaDe(p, b);
    await botonDejar(b).click();
    for (const p of [a, c]) {
      await expect(p.pagina.getByRole("status").filter({ hasText: `${b.username} dejó de presentar` })).toBeVisible();
    }
    for (const p of [a, c]) await esperarCamaraDe(p, b);

    // «Dejar de compartir» del navegador: termina la pista y avisa con «ended».
    await botonCompartir(b).click();
    for (const p of [a, c]) await esperarPantallaDe(p, b);
    await b.pagina.evaluate(() => {
      const pista = (window as unknown as VentanaE2E).pantallaE2E.pista!;
      pista.stop();
      pista.dispatchEvent(new Event("ended"));
    });
    await expect(botonCompartir(b)).toHaveAttribute("aria-pressed", "false");
    for (const p of [a, c]) await esperarCamaraDe(p, b);
  });

  test("9. cancelar el selector no cambia nada y un segundo intento de compartir recibe el error", async () => {
    await alAbrirSelector(b, "cancelar");
    await botonCompartir(b).click();
    await expect(botonCompartir(b)).toHaveAttribute("aria-pressed", "false");
    await expect(b.pagina.getByText(/No pudimos compartir/)).toHaveCount(0);
    await expect(casilla(a, b)).not.toContainText("Presentando");

    // B deja abierto el selector; mientras tanto A empieza a compartir. Cuando B elige, el servidor lo rechaza.
    await alAbrirSelector(b, "esperar");
    await botonCompartir(b).click();
    await botonCompartir(a).click();
    await esperarPantallaDe(b, a);
    await b.pagina.waitForFunction(() => (window as unknown as VentanaE2E).pantallaE2E.elegir !== undefined);
    await b.pagina.evaluate(() => (window as unknown as VentanaE2E).pantallaE2E.elegir!());
    await expect(b.pagina.getByRole("status").filter({ hasText: `${a.username} ya está compartiendo su pantalla. Espera a que termine.` })).toBeVisible();
    // La captura de B se soltó y los demás siguen viendo la pantalla de A.
    expect(await b.pagina.evaluate(() => (window as unknown as VentanaE2E).pantallaE2E.pista!.readyState)).toBe("ended");
    await esperarPantallaDe(c, a);
    await expect(casilla(c, b)).not.toContainText("Presentando");

    await alAbrirSelector(b, "normal");
    await botonDejar(a).click();
    for (const p of [b, c]) await esperarCamaraDe(p, a);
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

  test("10. quien entra tarde ve la pantalla compartida y los micrófonos silenciados", async () => {
    await botonCompartir(a).click();
    await b.pagina.getByRole("button", { name: "Apagar micrófono" }).click();
    await esperarPantallaDe(b, a);

    await entrarASala(c, salaId);
    await expect(casilla(c, b)).toHaveAccessibleName(/micrófono apagado/);
    await expect(casilla(c, b)).toContainText("sin micrófono");
    await expect(fila(c, b)).toContainText("Micrófono apagado");
    await expect(fila(c, a)).toContainText("Presentando su pantalla");
    await esperarPantallaDe(c, a);
    await expect(botonCompartir(c)).toHaveAccessibleDescription(new RegExp(`^${a.username} está presentando`));

    // Si quien presenta se va, termina la presentación para todos.
    await b.pagina.getByRole("button", { name: "Encender micrófono" }).click();
    await a.pagina.getByRole("link", { name: "Salir de la sala" }).click();
    await a.pagina.waitForURL("**/salas");
    for (const p of [b, c]) await expect(p.pagina.getByText("está presentando su pantalla", { exact: false })).toHaveCount(0);
    expect(await a.pagina.evaluate(() => (window as unknown as VentanaE2E).pantallaE2E.pista!.readyState)).toBe("ended");

    await entrarASala(a, salaId);
    await c.pagina.getByRole("link", { name: "Salir de la sala" }).click();
    await c.pagina.waitForURL("**/salas");
    await esperarVideosRemotos(a, 1);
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
      await expect(fila(p, c)).toContainText("Cámara apagada");
      await expect(fila(p, c)).toContainText("Micrófono apagado");
    }
  });

  test("11. quien no tiene cámara también puede compartir su pantalla", async () => {
    // C entró sin cámara ni micrófono: no hay pista que reemplazar, así que se agrega y se renegocia.
    await botonCompartir(c).click();
    for (const p of [a, b]) await esperarPantallaDe(p, c);
    await botonDejar(c).click();
    for (const p of [a, b]) {
      await expect(casilla(p, c)).not.toContainText("Presentando");
      await expect(casilla(p, c).locator("video")).toHaveCount(0);
    }
  });

  test("12. sin errores en la consola durante toda la prueba", () => {
    expect(erroresConsola).toEqual([]);
  });
});
