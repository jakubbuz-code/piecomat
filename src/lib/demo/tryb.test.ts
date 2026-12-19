/**
 * Granica demo/produkcja (AUD-031, AUD-032, AUD-068): dane, trasy i odznaki pokazowe tylko przy DEMO_MODE=true.
 * Test architektoniczny: pliki ścieżki leada, które sięgają po dane demo albo strefę demo, muszą sprawdzać trybDemo().
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { trybDemo } from "./tryb";

const SRC = path.resolve(import.meta.dirname, "../..");
const czytaj = (p: string) => readFileSync(path.join(SRC, p), "utf8");

function pliki(katalog: string): string[] {
  return readdirSync(katalog).flatMap((n) => {
    const p = path.join(katalog, n);
    if (statSync(p).isDirectory()) return n === "generated" ? [] : pliki(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("tryb demo", () => {
  it("tylko DEMO_MODE=true – nie dostępność bazy", () => {
    expect(trybDemo({ DEMO_MODE: "true" })).toBe(true);
    expect(trybDemo({ DEMO_MODE: "false", DATABASE_URL: "postgres://x" })).toBe(false);
    expect(trybDemo({})).toBe(false);
  });

  it("link do strefy pokazowej występuje tylko w plikach warunkowanych trybDemo()", () => {
    const zLinkiem = pliki(SRC).filter((p) => readFileSync(p, "utf8").includes('"/strefa-klienta/demo"'));
    expect(zLinkiem.length).toBeGreaterThan(0);
    for (const p of zLinkiem) expect(readFileSync(p, "utf8"), path.relative(SRC, p)).toMatch(/trybDemo\(\)/);
  });

  it("panele leadów: plakietka, liczniki i sekcje demo za trybDemo()", () => {
    for (const p of [
      "components/panel/Powloka.tsx", "app/(panele)/panel/layout.tsx", "app/(panele)/instalator/layout.tsx", "app/(panele)/instalator/page.tsx",
      "app/(panele)/panel/zapytania/page.tsx", "app/(panele)/panel/raporty/page.tsx", "app/(panele)/panel/crm/page.tsx",
      "app/(strona)/strefa-klienta/[token]/page.tsx", "lib/silnik/serwer.ts",
    ]) expect(czytaj(p), p).toMatch(/trybDemo\(\)/);
    // Plakietka „DEMO” w nagłówku paneli nie może być bezwarunkowa.
    expect(czytaj("components/panel/Powloka.tsx")).toMatch(/\{trybDemo\(\) && <span[^>]*>DEMO<\/span>\}/);
  });

  it("sesja konta pokazowego (bez uid) nie działa poza trybem demo", () => {
    expect(czytaj("lib/sesja.ts")).toMatch(/if \(!s\.uid && process\.env\.DEMO_MODE !== "true"\) return null;/);
  });
});

describe("silnik bez bazy poza trybem demo – brak wartości pokazowych (AUD-068)", () => {
  it("współczynniki puste, schematy puste", async () => {
    vi.resetModules();
    vi.doMock("server-only", () => ({}));
    vi.doMock("@/lib/db", () => ({ bazaDostepna: () => false, db: () => { throw new Error("bez bazy"); } }));
    const poprzedni = process.env.DEMO_MODE;
    process.env.DEMO_MODE = "false";
    try {
      const s = await import("@/lib/silnik/serwer");
      expect(await s.schematyDoDoboru()).toEqual([]);
      const w = await s.wspolczynnikiDoboru();
      expect(JSON.stringify(w)).not.toContain('"demo"');
      process.env.DEMO_MODE = "true";
      expect((await s.schematyDoDoboru()).length).toBeGreaterThan(0);
      expect(JSON.stringify(await s.wspolczynnikiDoboru())).toContain('"demo"');
    } finally {
      process.env.DEMO_MODE = poprzedni;
      vi.doUnmock("@/lib/db");
    }
  });
});
