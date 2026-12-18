// Pila de avisos, vista destacada al presentar y sala en celular, con tres navegadores. Usa los servidores y las
// cuentas de «Pruebas e2e» del README.

import { expect, test } from "@playwright/test";
import {
  abrirSalaDePrueba,
  anuncio,
  botonCompartir,
  botonDejar,
  cajasDeAvisos,
  casilla,
  cerrarSalaDePrueba,
  entrarASala,
  erroresConsola,
  esperarPantallaDe,
  esperarVideosRemotos,
  fila,
  type Participante,
} from "./ayudas";

test.describe.serial("Avisos, presentación y celular", () => {
  let a: Participante;
  let b: Participante;
  let c: Participante;
  let salaId = "";

  test.beforeAll(async ({ browser, request }) => {
    ({ a, b, c, salaId } = await abrirSalaDePrueba(browser, request));
  });
  test.afterAll(() => cerrarSalaDePrueba(a, [b, c], salaId));

  const mia = (p: Participante) => p.pagina.getByRole("listitem", { name: /^Video de .+ \(tú\)/ });

  async function revisarPila(p: Participante) {
    const cajas = await cajasDeAvisos(p);
    for (let i = 1; i < cajas.length; i++) {
      expect(cajas[i].top - cajas[i - 1].bottom, `«${cajas[i - 1].texto}» y «${cajas[i].texto}»`).toBeCloseTo(8, 0);
    }
    // Ninguno tapa la cabecera.
    const cabecera = (await p.pagina.locator("main > header").boundingBox())!;
    expect(cajas[0].top).toBeGreaterThanOrEqual(cabecera.y + cabecera.height);
    return cajas.map((caja) => caja.texto);
  }

  test("1. cuatro eventos seguidos: se apilan sin superponerse, primero el fijo y máximo tres temporales", async () => {
    await entrarASala(a, salaId, false); // sin cámara ni micrófono: queda el aviso rojo
    await entrarASala(b, salaId); // 1. B se unió
    await entrarASala(c, salaId); // 2. C se unió
    await Promise.all([b, c].map((p) => esperarVideosRemotos(p, 1)));
    await a.pagina.waitForTimeout(5500); // se van los de la entrada
    expect(await revisarPila(a)).toHaveLength(1);

    const mano = (p: Participante) => p.pagina.getByRole("button", { name: "Levantar la mano" }).click();
    await mano(b); // 1
    await expect(a.pagina.getByRole("status").filter({ hasText: `${b.username} levantó la mano` })).toBeVisible();
    await mano(c); // 2
    await expect(a.pagina.getByRole("status").filter({ hasText: `${c.username} levantó la mano` })).toBeVisible();
    await mano(b);
    await mano(b); // 3: la baja y la vuelve a levantar
    await expect.poll(async () => (await cajasDeAvisos(a)).length).toBe(4);
    await mano(c);
    await mano(c); // 4
    await expect.poll(async () => (await cajasDeAvisos(a)).at(-1)?.texto).toContain(c.username);

    const textos = await revisarPila(a);
    expect(textos).toHaveLength(4); // el fijo y tres temporales
    expect(textos[0]).toContain("Entraste sin cámara ni micrófono");
    expect(textos.slice(1)).toEqual([`${c.username} levantó la mano`, `${b.username} levantó la mano`, `${c.username} levantó la mano`]); // se fue el más viejo
    for (const p of [b, c]) await mano(p);
  });

  test("2. al presentar, la casilla destacada va arriba a todo el ancho y las demás en una fila debajo", async () => {
    await botonCompartir(b).click();
    for (const p of [a, c]) await esperarPantallaDe(p, b);

    const lista = (await c.pagina.getByRole("list", { name: "Personas en la sala" }).boundingBox())!;
    const destacada = (await casilla(c, b).boundingBox())!;
    const otras = [(await mia(c).boundingBox())!, (await casilla(c, a).boundingBox())!];
    expect(destacada.width).toBeGreaterThan(lista.width * 0.95);
    for (const otra of otras) {
      expect(otra.y).toBeGreaterThanOrEqual(destacada.y + destacada.height);
      expect(otra.y).toBeCloseTo(otras[0].y, 0);
    }
    expect(await casilla(c, b).evaluate((li) => getComputedStyle(li).borderTopWidth)).toBe("2px");

    // Quien presenta tiene su aviso de primero, con su botón; los demás, uno informativo que se anuncia una sola vez.
    expect((await revisarPila(b))[0]).toContain("Estás presentando tu pantalla");
    expect((await revisarPila(c))[0]).toBe(`${b.username} está presentando su pantalla`);
    await expect(anuncio(c, `${b.username} empezó a presentar`)).toHaveCount(1);

    // El motivo se ve al enfocar el botón ocupado.
    await botonCompartir(c).focus();
    await expect(c.pagina.getByRole("tooltip").locator("visible=true").first()).toHaveText(`${b.username} está compartiendo su pantalla`);

    await b.pagina.getByRole("button", { name: "Dejar de compartir", exact: true }).click();
    await expect(botonDejar(b)).toHaveCount(0);
    await expect(botonCompartir(b)).toBeFocused(); // el botón que se tocó ya no existe
    await expect(casilla(c, b)).not.toContainText("Presentando");
    await expect.poll(async () => (await casilla(c, b).boundingBox())!.width).toBeLessThan(lista.width * 0.6); // vuelve la cuadrícula
  });

  test("3. en celular se leen varios mensajes, la barra no tapa el chat y el teclado tampoco", async () => {
    for (let i = 1; i <= 6; i++) {
      await b.pagina.getByRole("textbox", { name: "Escribe un mensaje" }).fill(`Mensaje ${i}`);
      await b.pagina.getByRole("button", { name: "Enviar mensaje" }).click();
      await expect(b.pagina.getByRole("log")).toContainText(`Mensaje ${i}`);
    }
    await c.pagina.setViewportSize({ width: 375, height: 812 });
    const campo = c.pagina.getByRole("textbox", { name: "Escribe un mensaje" });
    const barra = c.pagina.getByRole("toolbar", { name: "Controles de la sala" });
    const libre = async () => (await barra.boundingBox())!.y - ((await campo.boundingBox())!.y + (await campo.boundingBox())!.height);

    await campo.click();
    expect(await libre()).toBeGreaterThan(0);
    for (const n of [3, 4, 5, 6]) await expect(c.pagina.getByText(`Mensaje ${n}`, { exact: true })).toBeInViewport({ ratio: 1 });

    // Teclado abierto: Chrome de Android achica la página.
    await c.pagina.setViewportSize({ width: 375, height: 430 });
    await expect(campo).toBeFocused();
    await expect.poll(libre).toBeGreaterThan(0);
    await expect(campo).toBeInViewport({ ratio: 1 });

    // Casilla angosta: solo el nombre a la vista; el estado completo queda en el nombre accesible.
    await c.pagina.setViewportSize({ width: 375, height: 812 });
    await expect(casilla(c, a).getByText("cámara apagada")).toBeHidden();
    await expect(casilla(c, a)).toHaveAccessibleName(/cámara apagada, micrófono apagado/);
    await expect(casilla(c, a).getByTitle(a.username, { exact: true })).toBeVisible();
  });

  test("4. en celular horizontal la barra no tapa nada, y a 360 px los nombres se leen completos", async () => {
    await botonCompartir(b).click();
    await esperarPantallaDe(c, b);
    await c.pagina.setViewportSize({ width: 812, height: 375 });
    const barra = (await c.pagina.getByRole("toolbar", { name: "Controles de la sala" }).boundingBox())!;
    expect(barra.y).toBeGreaterThanOrEqual(0);
    expect(barra.y + barra.height).toBeLessThanOrEqual(375);

    await c.pagina.getByRole("tab", { name: /^Participantes/ }).click();
    for (const zona of [casilla(c, b), c.pagina.locator("#panel-sala"), c.pagina.locator("main > header button").last()]) {
      const caja = (await zona.boundingBox())!;
      expect(caja.x + caja.width).toBeLessThanOrEqual(barra.x);
    }
    // El menú se abre hacia la izquierda, completo a la vista.
    await c.pagina.getByRole("button", { name: "Más opciones" }).click();
    await expect(c.pagina.getByRole("button", { name: "Silenciar a los demás" })).toBeInViewport({ ratio: 1 });
    await expect(c.pagina.getByRole("button", { name: "Atajos de teclado" })).toBeInViewport({ ratio: 1 });
    await c.pagina.keyboard.press("Escape");
    // Las reacciones tienen su propio botón; su panel también se ve completo.
    await c.pagina.getByRole("button", { name: "Reacciones" }).click();
    await expect(c.pagina.getByRole("group", { name: "Reacciones" })).toBeInViewport({ ratio: 1 });
    await c.pagina.keyboard.press("Escape");

    await c.pagina.setViewportSize({ width: 360, height: 640 });
    const cortado = await fila(c, b).getByText(b.username, { exact: true }).evaluate((nombre) => nombre.scrollWidth > nombre.clientWidth);
    expect(cortado).toBe(false);
    await botonDejar(b).click();
  });

  test("5. sin errores en la consola", () => {
    expect(erroresConsola).toEqual([]);
  });
});
