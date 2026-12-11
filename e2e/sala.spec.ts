// Herramientas de la sala con tres navegadores: quién habla, volumen por persona, fijar, dispositivos, mensajes sin
// leer y atajos de teclado. Usa los servidores y las cuentas de «Pruebas e2e» del README.

import { expect, test } from "@playwright/test";
import {
  abrirSalaDePrueba,
  casilla,
  cerrarSalaDePrueba,
  entrarASala,
  erroresConsola,
  esperarVideoDe,
  esperarVideosRemotos,
  fila,
  type Participante,
  volumenRecibido,
} from "./ayudas";

test.describe.serial("Herramientas de la sala", () => {
  let a: Participante;
  let b: Participante;
  let c: Participante;
  let salaId = "";

  test.beforeAll(async ({ browser, request }) => {
    ({ a, b, c, salaId } = await abrirSalaDePrueba(browser, request));
    for (const p of [a, b, c]) await entrarASala(p, salaId);
    await Promise.all([a, b, c].map((p) => esperarVideosRemotos(p, 2)));
  });

  test.afterAll(() => cerrarSalaDePrueba(a, [b, c], salaId));

  // Opacidad máxima del borde de voz en dos segundos (el micrófono falso pita cada segundo).
  const vozDe = (p: Participante, de: Participante) =>
    casilla(p, de).evaluate(async (li) => {
      let maxima = 0;
      for (let i = 0; i < 40; i++) {
        const borde = li.querySelector<HTMLElement>("[data-voz]");
        maxima = Math.max(maxima, Number(borde?.style.opacity ?? 0));
        await new Promise((listo) => setTimeout(listo, 50));
      }
      return maxima;
    });

  test("1. se marca quién está hablando, y deja de marcarse al silenciar", async () => {
    expect(await vozDe(a, b)).toBe(1);
    await b.pagina.getByRole("button", { name: "Apagar micrófono" }).click();
    await expect(casilla(a, b)).toHaveAccessibleName(/micrófono apagado/);
    expect(await vozDe(a, b)).toBe(0);
    await b.pagina.getByRole("button", { name: "Encender micrófono" }).click();
  });

  test("2. silenciar a una persona solo para mí no afecta a los demás", async () => {
    await a.pagina.getByRole("tab", { name: /Participantes/ }).click();
    await a.pagina.getByRole("button", { name: `Opciones de ${b.username}` }).click();
    const volumen = a.pagina.getByRole("slider", { name: /Volumen/ });
    await volumen.fill("40");
    const audios = () => a.pagina.locator("audio").evaluateAll((lista) => lista.map((x) => [(x as HTMLAudioElement).muted, (x as HTMLAudioElement).volume]));
    expect((await audios()).sort()).toEqual([[false, 0.4], [false, 1]]);

    await a.pagina.getByRole("button", { name: `Silenciar a ${b.username} solo para ti` }).click();
    await expect(casilla(a, b)).toHaveAccessibleName(/silenciado para ti/);
    await expect(fila(a, b)).toContainText("Silenciado para ti");
    expect((await audios()).filter(([muted]) => muted)).toHaveLength(1);
    // B sigue con su micrófono encendido y C lo sigue oyendo.
    await expect(casilla(c, b)).toHaveAccessibleName(/micrófono encendido$/);
    expect(await volumenRecibido(c)).toBeGreaterThan(0.01);

    await a.pagina.getByRole("button", { name: `Silenciar a ${b.username} solo para ti` }).click();
    await expect(casilla(a, b)).not.toHaveAccessibleName(/silenciado para ti/);
  });

  test("3. fijar a una persona la muestra primero y en grande, sin perder el foco", async () => {
    const primera = a.pagina.getByRole("list", { name: "Personas en la sala" }).getByRole("listitem").first();
    const fijar = a.pagina.getByRole("button", { name: `Fijar a ${c.username} en grande` });
    await fijar.click();
    await expect(primera).toHaveAccessibleName(new RegExp(`^Video de ${c.username},`));
    await expect(fijar).toHaveAttribute("aria-pressed", "true");
    await expect(fijar).toBeFocused();
    expect((await casilla(a, c).boundingBox())!.width).toBeGreaterThan((await casilla(a, b).boundingBox())!.width * 2);
    await expect(a.pagina.getByRole("button", { name: `Ver a ${c.username} en pantalla completa` })).toBeVisible();
    await esperarVideoDe(a, c);

    await fijar.click();
    await expect(primera).toHaveAccessibleName(/\(tú\)/);
    await expect(fijar).toBeFocused();
  });

  test("4. cambiar de micrófono no corta la videollamada y respeta el silencio", async () => {
    await b.pagina.getByRole("button", { name: "Más opciones" }).click();
    await b.pagina.getByRole("button", { name: "Elegir cámara y micrófono" }).click();
    const lista = b.pagina.getByRole("dialog").getByLabel("Micrófono");
    const antes = await lista.inputValue();
    await lista.selectOption({ index: 1 });
    await expect(lista).not.toHaveValue(antes);
    await expect(b.pagina.getByRole("dialog").getByRole("alert")).toHaveCount(0);
    await b.pagina.getByRole("button", { name: "Listo" }).click();
    await expect(b.pagina.getByRole("button", { name: "Más opciones" })).toBeFocused();

    // Con A en silencio, lo que oye C viene del micrófono nuevo de B.
    await a.pagina.getByRole("button", { name: "Apagar micrófono" }).click();
    await expect(casilla(c, a)).toHaveAccessibleName(/micrófono apagado/);
    await c.pagina.waitForTimeout(500);
    expect(await volumenRecibido(c)).toBeGreaterThan(0.01);

    // Silenciado y cambiando otra vez de micrófono: sigue en silencio.
    await b.pagina.getByRole("button", { name: "Apagar micrófono" }).click();
    await b.pagina.getByRole("button", { name: "Más opciones" }).click();
    await b.pagina.getByRole("button", { name: "Elegir cámara y micrófono" }).click();
    await lista.selectOption(antes);
    await expect(lista).toHaveValue(antes);
    await b.pagina.getByRole("button", { name: "Listo" }).click();
    await c.pagina.waitForTimeout(500);
    expect(await volumenRecibido(c)).toBeLessThan(0.01);
    for (const p of [a, b]) await p.pagina.getByRole("button", { name: "Encender micrófono" }).click();
  });

  test("5. los mensajes sin leer se cuentan en la pestaña y se borran al abrir el chat", async () => {
    const chat = a.pagina.getByRole("tab", { name: /^Chat/ });
    for (const texto of ["Hola", "¿Empezamos?"]) {
      await b.pagina.getByRole("textbox", { name: "Escribe un mensaje" }).fill(texto);
      await b.pagina.getByRole("button", { name: "Enviar mensaje" }).click();
    }
    await expect(chat).toHaveAccessibleName(/2\s*sin leer/);
    await expect(b.pagina.getByRole("tab", { name: /^Chat/ })).toHaveAccessibleName("Chat"); // los propios no cuentan
    await chat.click();
    await expect(chat).toHaveAccessibleName("Chat");
  });

  test("6. los atajos de teclado funcionan también al escribir en el chat", async () => {
    await b.pagina.getByRole("textbox", { name: "Escribe un mensaje" }).click();
    await b.pagina.keyboard.press("ControlOrMeta+d");
    await expect(casilla(a, b)).toHaveAccessibleName(/micrófono apagado/);
    await b.pagina.keyboard.press("ControlOrMeta+e");
    await expect(casilla(a, b)).toHaveAccessibleName(/cámara apagada/);
    await expect(b.pagina.getByRole("textbox", { name: "Escribe un mensaje" })).toBeFocused();
    await b.pagina.keyboard.press("ControlOrMeta+d");
    await b.pagina.keyboard.press("ControlOrMeta+e");
    await expect(casilla(a, b)).toHaveAccessibleName(/cámara encendida, micrófono encendido/);
    await esperarVideoDe(a, b);
  });

  test("7. sin errores en la consola", () => {
    expect(erroresConsola).toEqual([]);
  });
});
