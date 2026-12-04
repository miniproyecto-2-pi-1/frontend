import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// Pruebas de punta a punta (e2e) de la videollamada (US-12). Ver «Pruebas e2e» en el README.
// Las cuentas de prueba van en .env.e2e.local, que nunca se sube al repositorio (ver .env.e2e.example).
if (existsSync(".env.e2e.local")) process.loadEnvFile(".env.e2e.local");

const URL_FRONTEND = process.env.E2E_URL_FRONTEND ?? "http://localhost:5173";

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: URL_FRONTEND,
    // Chrome instalado en el equipo (no hace falta descargar navegadores). Con E2E_NAVEGADOR=chromium se usa el
    // de Playwright (npx playwright install chromium).
    channel: process.env.E2E_NAVEGADOR === "chromium" ? undefined : "chrome",
    headless: process.env.E2E_VER !== "1",
    trace: "retain-on-failure",
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream", // acepta el permiso de cámara y micrófono sin preguntar
        "--use-fake-device-for-media-stream", // cámara y micrófono falsos (imagen y tono de prueba)
        "--autoplay-policy=no-user-gesture-required",
      ],
    },
  },
  // Levanta el frontend contra los servidores de verdad: VITE_USE_MOCKS=false gana sobre lo que diga .env.local.
  // No reutiliza un «npm run dev» abierto, porque podría estar en modo simulado. Los backends van aparte (README).
  webServer: process.env.E2E_URL_FRONTEND
    ? undefined
    : {
        command: "npm run dev",
        url: URL_FRONTEND,
        reuseExistingServer: false,
        timeout: 60_000,
        env: { VITE_USE_MOCKS: "false", VITE_MOCK_SESION: "false" },
      },
});
