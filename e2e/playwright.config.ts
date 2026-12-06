import { defineConfig, devices } from "playwright/test";
import { config } from "dotenv";
import path from "node:path";

/**
 * Testy end-to-end całości (etap 16). Uruchamiane przez `npm run e2e` (scripts/e2e.mjs), NIE przez vitest.
 * Serwer: next dev na porcie E2E_PORT (domyślnie 3112) z DEMO_MODE=true, po seedzie bazy z .env (DATABASE_URL).
 * Testy korzystają z jednej bazy, więc działają sekwencyjnie (1 worker).
 */
const katalog = path.resolve(__dirname, "..");
config({ path: path.join(katalog, ".env"), quiet: true });

/**
 * Seed i testy zmieniają dane – bezpiecznik przed uruchomieniem na cudzej (np. produkcyjnej) bazie:
 * E2E_DATABASE_URL (jawnie wskazana baza testowa) albo DATABASE_URL tylko na localhost / 127.0.0.1.
 */
function bazaTestowa(): string {
  const jawna = process.env.E2E_DATABASE_URL;
  if (jawna) return jawna;
  const adres = process.env.DATABASE_URL ?? "";
  let host = "";
  try { host = new URL(adres).hostname; } catch { /* brak lub zły adres */ }
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error(`Testy e2e przerwane: DATABASE_URL wskazuje na host „${host || "brak"}”, a nie localhost/127.0.0.1. Ustaw E2E_DATABASE_URL na bazę testową.`);
  }
  return adres;
}
const DATABASE_URL = bazaTestowa();
// Testy (pomocnicze.ts) i seed czytają DATABASE_URL – wszędzie ta sama, sprawdzona baza.
process.env.DATABASE_URL = DATABASE_URL;

const PORT = Number(process.env.E2E_PORT ?? 3112);
const ADRES = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: __dirname,
  testMatch: /.*\.spec\.ts$/,
  outputDir: path.join(process.env.TMPDIR ?? "/tmp", "piecomat-e2e-wyniki"),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: ADRES,
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
    trace: "off",
    screenshot: "off",
    video: "off",
    navigationTimeout: 90_000,
    ...(process.env.E2E_CHROMIUM ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM } } : {}),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } }],
  webServer: {
    command: `npm run db:seed && npx next dev --webpack -p ${PORT}`,
    cwd: katalog,
    url: `${ADRES}/api/zdrowie`,
    reuseExistingServer: true,
    timeout: 240_000,
    stdout: "ignore",
    stderr: "pipe",
    env: { DATABASE_URL, DEMO_MODE: "true", ANALITYKA_DOSTAWCA: process.env.ANALITYKA_DOSTAWCA ?? "", NOINDEX: "true" },
  },
});
