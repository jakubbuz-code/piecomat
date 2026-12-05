#!/usr/bin/env node
/**
 * Uruchomienie testów end-to-end (Playwright, katalog e2e/). Osobno od `npm test` (vitest).
 *
 * Szukamy runnera Playwright kolejno: @playwright/test w projekcie, playwright w projekcie, globalna instalacja
 * (NODE_PATH / `npm root -g`). Nie dodajemy Playwright do zależności projektu, żeby nie zmieniać obrazu produkcyjnego;
 * na maszynie deweloperskiej wystarczy `npm i -g playwright` (przeglądarki: `npx playwright install chromium`).
 *
 * Przykłady: `npm run e2e`, `npm run e2e -- e2e/mobilne.spec.ts`, `E2E_PORT=3200 npm run e2e`.
 */
import { createRequire } from "node:module";
import { execSync, spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const katalogProjektu = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(katalogProjektu, "package.json"));

function znajdzCli() {
  for (const pakiet of ["@playwright/test", "playwright"]) {
    try {
      const pj = require.resolve(`${pakiet}/package.json`);
      return { cli: path.join(path.dirname(pj), "cli.js"), katalogModulow: path.dirname(path.dirname(pj)) };
    } catch {}
  }
  try {
    const globalny = execSync("npm root -g", { encoding: "utf8" }).trim();
    const pj = createRequire(path.join(globalny, "noop.js")).resolve("playwright/package.json");
    return { cli: path.join(path.dirname(pj), "cli.js"), katalogModulow: globalny };
  } catch {}
  return null;
}

const znaleziony = znajdzCli();
if (!znaleziony) {
  console.error("Nie znaleziono Playwright. Zainstaluj go globalnie: `npm i -g playwright` i `npx playwright install chromium`.");
  process.exit(1);
}

// Pliki testów importują „playwright/test” – NODE_PATH pozwala znaleźć globalną instalację.
const nodePath = [znaleziony.katalogModulow, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
const argumenty = [znaleziony.cli, "test", "-c", path.join(katalogProjektu, "e2e/playwright.config.ts"), "--trace", "off", ...process.argv.slice(2)];
const proces = spawn(process.execPath, argumenty, { stdio: "inherit", cwd: katalogProjektu, env: { ...process.env, NODE_PATH: nodePath } });
proces.on("exit", (kod) => process.exit(kod ?? 1));
