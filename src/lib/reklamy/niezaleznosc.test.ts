/**
 * Zasada 6 i 15g: reklamy, płatne wyróżnienia i oferty partnerów NIGDY nie wpływają na dobór, ranking, ocenę,
 * wycenę ani rekomendowanego / przydzielonego instalatora. Test sprawdza graf importów: z modułów decyzyjnych
 * nie da się dojść do kodu reklam, ofert dodatkowych ani zgód cookies – więc nie mogą one zmienić wyniku.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../..");

function rozwiaz(spec: string, z: string): string | null {
  let baza: string;
  if (spec.startsWith("@/")) baza = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) baza = path.resolve(path.dirname(z), spec);
  else return null; // pakiety zewnętrzne
  for (const k of [baza, `${baza}.ts`, `${baza}.tsx`, path.join(baza, "index.ts")]) if (existsSync(k) && !k.endsWith("/")) { try { readFileSync(k); return k; } catch { /* katalog */ } }
  return null;
}

function zasieg(start: string[]): Set<string> {
  const widziane = new Set<string>();
  const kolejka = [...start];
  while (kolejka.length) {
    const plik = kolejka.pop()!;
    if (widziane.has(plik)) continue;
    widziane.add(plik);
    const kod = readFileSync(plik, "utf8");
    for (const m of kod.matchAll(/(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      const r = rozwiaz(m[1] ?? m[2], plik);
      if (r && !r.includes(`${path.sep}generated${path.sep}`)) kolejka.push(r);
    }
  }
  return widziane;
}

const pliki = (katalog: string) => readdirSync(path.join(SRC, katalog)).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.")).map((f) => path.join(SRC, katalog, f));

/** Moduły decydujące o doborze, rankingu (porównywarka), ocenie, wycenie, dotacji i instalatorze. */
const DECYZYJNE = [
  path.join(SRC, "lib/dobor.ts"), path.join(SRC, "lib/zestawy.ts"), path.join(SRC, "lib/wycena.ts"), path.join(SRC, "lib/wycenaZParametrow.ts"),
  ...pliki("lib/silnik"), ...pliki("lib/przydzialy"), ...pliki("lib/czasReakcji"), ...pliki("lib/leady"), ...pliki("lib/cenniki"),
  ...pliki("lib/dotacje"), ...pliki("lib/antysmog"), ...pliki("components/porownaj"),
  // Operacje na zapytaniach (statusy, przydział), dane katalogu i rankingów oraz obsługa instalatorów.
  path.join(SRC, "lib/demo/operacje.ts"), path.join(SRC, "lib/demo/katalog.ts"), ...pliki("lib/zapytania"), ...pliki("lib/instalatorzy"),
];

const ZAKAZANE = [`${path.sep}lib${path.sep}reklamy${path.sep}`, `${path.sep}lib${path.sep}oferty${path.sep}`, `${path.sep}components${path.sep}reklamy${path.sep}`, `${path.sep}components${path.sep}oferty${path.sep}`, "zgodyCookies"];

describe("reklamy i oferty nie wpływają na dobór, ranking ani rekomendację", () => {
  it("lista modułów decyzyjnych jest niepusta i istnieje", () => {
    expect(DECYZYJNE.length).toBeGreaterThan(15);
    for (const p of DECYZYJNE) expect(existsSync(p)).toBe(true);
  });

  it("test wykrywa naruszenie (kontrola samego testu)", () => {
    const strona = path.join(SRC, "app/(strona)/dobor/wynik/page.tsx");
    expect([...zasieg([strona])].some((p) => ZAKAZANE.some((z) => p.includes(z)))).toBe(true);
  });

  it("z żadnego modułu decyzyjnego nie da się zaimportować reklam ani ofert", () => {
    const osiagalne = [...zasieg(DECYZYJNE)];
    const naruszenia = osiagalne.filter((p) => ZAKAZANE.some((z) => p.includes(z)));
    expect(naruszenia).toEqual([]);
    expect(osiagalne.length).toBeGreaterThan(DECYZYJNE.length); // graf faktycznie przeszukany
  });
});
