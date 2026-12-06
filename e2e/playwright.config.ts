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
    env: { DEMO_MODE: "true", ANALITYKA_DOSTAWCA: process.env.ANALITYKA_DOSTAWCA ?? "", NOINDEX: "true" },
  },
});
