import { describe, expect, it } from "vitest";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { czytajZDysku, katalogPlikow, usunZDysku, zapiszNaDysku } from "@/lib/pliki/katalog";

describe("katalog plików", () => {
  it("domyślnie dane/pliki, nigdy w public/", () => {
    expect(katalogPlikow({}, "/app")).toBe("/app/dane/pliki");
    expect(katalogPlikow({ KATALOG_PLIKOW: "/dane/pliki" }, "/app")).toBe("/dane/pliki");
    expect(() => katalogPlikow({ KATALOG_PLIKOW: "public/upload" }, "/app")).toThrow();
    expect(() => katalogPlikow({ KATALOG_PLIKOW: "/app/public" }, "/app")).toThrow();
  });
  it("zapis pod losową nazwą, odczyt i usunięcie; klucz nie pozwala wyjść z katalogu", async () => {
    const k = await mkdtemp(path.join(tmpdir(), "pcm-pliki-"));
    const klucz = await zapiszNaDysku(new Uint8Array([1, 2, 3]), k);
    expect(klucz).toMatch(/^[a-f0-9]{32}$/);
    expect([...(await czytajZDysku(klucz, k))]).toEqual([1, 2, 3]);
    await usunZDysku(klucz, k);
    expect(await readdir(k)).toEqual([]);
    await expect(czytajZDysku("../../etc/passwd", k)).rejects.toThrow("Niepoprawny klucz");
  });
});
