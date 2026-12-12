import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("PDF poradnika za e-mail", async () => {
  const { plikPoradnika } = await import("./plikPoradnika");
  const { poradnikPdf } = await import("./poradniki");

  it("bez PORADNIK_PDF generuje PDF z poradnika MDX raz (wersja = skrót treści)", async () => {
    const katalog = mkdtempSync(path.join(tmpdir(), "poradnik-"));
    const env = { KATALOG_PLIKOW: katalog };
    const p = await plikPoradnika(env);
    expect(p?.zrodlo).toBe("mdx");
    expect(p?.sciezka.startsWith(path.join(katalog, "poradniki", poradnikPdf()!.slug))).toBe(true);
    expect(readFileSync(p!.sciezka).subarray(0, 5).toString()).toBe("%PDF-");
    expect(p?.dataAktualizacji).toMatch(/^\d{4}-\d{2}-\d{2}$/); // data aktualizacji z nagłówka poradnika
    expect((await plikPoradnika(env))?.sciezka).toBe(p?.sciezka);
  }, 20000);

  it("PORADNIK_PDF od właściciela ma pierwszeństwo; bez poradnika i pliku – null", async () => {
    const katalog = mkdtempSync(path.join(tmpdir(), "poradnik-"));
    const wlasny = path.join(katalog, "wlasny.pdf");
    writeFileSync(wlasny, "%PDF-1.4");
    expect(await plikPoradnika({ KATALOG_PLIKOW: katalog, PORADNIK_PDF: wlasny })).toEqual({ sciezka: wlasny, zrodlo: "plik", dataAktualizacji: null });
    expect(await plikPoradnika({ KATALOG_PLIKOW: katalog }, null)).toBeNull();
  });
});
