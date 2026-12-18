// Participar y moderar con tres navegadores: manos, reacciones, acciones del anfitrión, expulsión y sala de espera.
// A crea la sala, así que es la anfitriona. Usa los servidores y las cuentas de «Pruebas e2e» del README.

import { expect, test } from "@playwright/test";
import {
  abrirSalaDePrueba,
  anuncio,
  botonCompartir,
  casilla,
  cerrarSalaDePrueba,
  entrarASala,
  erroresConsola,
  esperarCamaraDe,
  esperarPantallaDe,
  esperarVideosRemotos,
  fila,
  type Participante,
} from "./ayudas";

test.describe.serial("Participar y moderar", () => {
  let a: Participante;
  let b: Participante;
  let c: Participante;
  let salaId = "";

  test.beforeAll(async ({ browser, request }) => {
    ({ a, b, c, salaId } = await abrirSalaDePrueba(browser, request));
    for (const p of [a, b, c]) await entrarASala(p, salaId);
    await Promise.all([a, b, c].map((p) => esperarVideosRemotos(p, 2)));
    await a.pagina.getByRole("tab", { name: /Participantes/ }).click();
  });

  test.afterAll(() => cerrarSalaDePrueba(a, [b, c], salaId));

  const mano = (p: Participante) => p.pagina.getByRole("button", { name: "Levantar la mano" });
  const aviso = (p: Participante, texto: string | RegExp) => p.pagina.getByRole("status").filter({ hasText: texto });
  // Abre (si hace falta) las opciones de «de» en la lista de «p».
  async function abrirOpciones(p: Participante, de: Participante) {
    const boton = p.pagina.getByRole("button", { name: `Opciones de ${de.username}` });
    if ((await boton.getAttribute("aria-expanded")) !== "true") await boton.click();
  }

  test("1. las manos levantadas se ven en orden y se pueden bajar", async () => {
    await c.pagina.keyboard.press("Control+Alt+h"); // atajo
    await expect(aviso(a, `${c.username} levantó la mano`)).toBeVisible();
    await mano(b).click();
    for (const p of [a, b, c]) {
      await expect(casilla(p, c).or(p.pagina.getByRole("listitem", { name: /\(tú\).*turno 1$/ }))).toHaveAccessibleName(/mano levantada, turno 1/);
    }
    await expect(casilla(a, b)).toHaveAccessibleName(/mano levantada, turno 2/);
    await expect(fila(a, b)).toContainText("turno 2");

    await mano(c).click();
    await expect(casilla(a, b)).toHaveAccessibleName(/mano levantada, turno 1/);

    // La anfitriona baja la de B.
    await abrirOpciones(a, b);
    await a.pagina.getByRole("button", { name: "Bajar su mano" }).click();
    await expect(mano(b)).toHaveAttribute("aria-pressed", "false");
    await expect(casilla(c, b)).not.toHaveAccessibleName(/mano levantada/);
  });

  test("2. una reacción se ve en la casilla de quien la envía y se anuncia", async () => {
    await b.pagina.getByRole("button", { name: "Más opciones" }).click();
    await b.pagina.getByRole("button", { name: "Reaccionar: aplausos" }).click();
    for (const p of [a, c]) {
      await expect(casilla(p, b)).toContainText("👏");
      await expect(anuncio(p, `${b.username} reaccionó: aplausos`)).toHaveCount(1);
    }
    await expect(casilla(a, b)).not.toContainText("👏"); // se va sola
    await b.pagina.keyboard.press("Escape");
  });

  test("3. la anfitriona apaga el micrófono de una sola persona, y esa persona puede volver a encenderlo", async () => {
    await abrirOpciones(a, b);
    await a.pagina.getByRole("button", { name: "Apagar su micrófono" }).click();
    await expect(aviso(b, "El anfitrión apagó tu micrófono")).toBeVisible();
    for (const p of [a, c]) await expect(casilla(p, b)).toHaveAccessibleName(/micrófono apagado/);
    await expect(casilla(a, c)).toHaveAccessibleName(/micrófono encendido/);
    // No hay forma de encendérselo.
    await expect(a.pagina.getByRole("button", { name: /Encender su micrófono|Apagar su micrófono/ }).locator("visible=true")).toHaveCount(0);
    await b.pagina.getByRole("button", { name: "Encender micrófono" }).click();
    await expect(casilla(a, b)).toHaveAccessibleName(/micrófono encendido/);
  });

  test("4. la anfitriona detiene la pantalla de otra persona", async () => {
    await botonCompartir(b).click();
    await esperarPantallaDe(c, b);
    await abrirOpciones(a, b);
    await a.pagina.getByRole("button", { name: "Detener su pantalla" }).click();
    await expect(aviso(b, "El anfitrión detuvo tu pantalla compartida")).toBeVisible();
    for (const p of [a, c]) await esperarCamaraDe(p, b);
    await expect(botonCompartir(b)).toHaveAttribute("aria-pressed", "false");
  });

  test("5. quien no es anfitrión no ve las acciones", async () => {
    await b.pagina.getByRole("tab", { name: /Participantes/ }).click();
    await abrirOpciones(b, c);
    await expect(b.pagina.getByRole("slider", { name: /Volumen/ })).toBeVisible();
    await expect(b.pagina.getByRole("button", { name: /^Sacar a|Apagar su micrófono/ })).toHaveCount(0);
  });

  test("6. sacar a alguien lo quita del video y del chat, y no puede volver hasta que lo dejen", async () => {
    await abrirOpciones(a, c);
    await a.pagina.getByRole("button", { name: `Sacar a ${c.username} de la sala` }).click();
    await a.pagina.getByRole("dialog").getByRole("button", { name: "Sacar de la sala" }).click();

    const titulo = c.pagina.getByRole("heading", { name: "El anfitrión te sacó de esta sala" });
    await expect(titulo).toBeFocused();
    await expect(c.pagina.locator("video")).toHaveCount(0);
    for (const p of [a, b]) {
      await expect(casilla(p, c)).toHaveCount(0);
      await esperarVideosRemotos(p, 1);
    }

    // Ni recargando: el servidor no lo deja pasar.
    await c.pagina.reload();
    await expect(titulo).toBeVisible();

    await a.pagina.getByRole("button", { name: `Dejar volver a ${c.username}` }).click();
    await expect(a.pagina.getByRole("button", { name: `Dejar volver a ${c.username}` })).toHaveCount(0);
    await c.pagina.getByRole("button", { name: "Intentar entrar" }).click();
    await c.pagina.getByRole("button", { name: "Permitir cámara y micrófono" }).click();
    await Promise.all([a, b, c].map((p) => esperarVideosRemotos(p, 2)));
  });

  test("7. con sala de espera, la anfitriona decide quién entra", async () => {
    await c.pagina.getByRole("link", { name: "Salir de la sala" }).click();
    await c.pagina.waitForURL("**/salas");
    // La sala de espera se activa en Participantes, no en el menú de la sala.
    await a.pagina.getByRole("tab", { name: /^Participantes/ }).click();
    await a.pagina.getByRole("switch", { name: "Sala de espera" }).click();
    await expect(aviso(a, /Sala de espera activada/)).toBeVisible();

    // C ya había estado adentro, pero al salir antes de activarla no quedó admitido: espera.
    await c.pagina.goto(`/salas/${salaId}`);
    await expect(c.pagina.getByRole("heading", { name: "Espera a que te acepten" })).toBeVisible();
    await expect(c.pagina.getByRole("button", { name: "Permitir cámara y micrófono" })).toHaveCount(0);
    await expect(anuncio(a, `${c.username} quiere entrar a la sala`)).toHaveCount(1);
    await expect(b.pagina.getByRole("button", { name: `Aceptar a ${c.username}` })).toHaveCount(0);
    // El aviso de la anfitriona lleva a Participantes, donde está Aceptar y Rechazar.
    await a.pagina.getByRole("button", { name: "Ver en Participantes" }).click();
    await expect(a.pagina.getByRole("button", { name: `Aceptar a ${c.username}` })).toBeFocused();

    await a.pagina.getByRole("button", { name: `Rechazar a ${c.username}` }).first().click();
    await expect(c.pagina.getByRole("heading", { name: "El anfitrión no aceptó tu entrada" })).toBeVisible();
    await c.pagina.getByRole("button", { name: "Volver a pedir" }).click();

    await a.pagina.getByRole("button", { name: `Aceptar a ${c.username}` }).first().click();
    await c.pagina.getByRole("button", { name: "Permitir cámara y micrófono" }).click(); // entró sin hacer nada más
    await Promise.all([a, b, c].map((p) => esperarVideosRemotos(p, 2)));

    // Ya aceptado, recargar no lo hace esperar otra vez.
    await entrarASala(c, salaId);
    await esperarVideosRemotos(c, 2);
  });

  test("8. sin errores en la consola", () => {
    expect(erroresConsola).toEqual([]);
  });
});
