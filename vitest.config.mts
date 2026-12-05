import { configDefaults, defineConfig } from "vitest/config";
import { config } from "dotenv";
import path from "node:path";

// Testy bazodanowe (src/lib/portfel/ksiega.test.ts) potrzebują DATABASE_URL. Wczytujemy z .env TYLKO tę zmienną
// (bez DEMO_MODE itp.), żeby `npm test` je uruchamiał, a pozostałe testy nie zależały od lokalnego .env.
const zPliku = config({ quiet: true, processEnv: {} }).parsed ?? {};
const env: Record<string, string> = {};
if (!process.env.DATABASE_URL && zPliku.DATABASE_URL) env.DATABASE_URL = zPliku.DATABASE_URL;

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // e2e/ (Playwright) uruchamia `npm run e2e`, nie vitest.
  test: { environment: "node", env, exclude: [...configDefaults.exclude, "e2e/**"] },
});
