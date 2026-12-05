import { describe, expect, it } from "vitest";
import { tokenZdjec, zapytanieZTokenu } from "@/lib/pliki/token";

describe("token linku do zdjęć", () => {
  it("zwraca id zapytania dla ważnego tokenu", async () => {
    expect(await zapytanieZTokenu(await tokenZdjec("z1"))).toBe("z1");
  });
  it("odrzuca zmieniony, wygasły i pusty token", async () => {
    const t = await tokenZdjec("z1");
    expect(await zapytanieZTokenu(t.slice(0, -2) + "xx")).toBeNull();
    expect(await zapytanieZTokenu(await tokenZdjec("z1", new Date(Date.now() - 31 * 86400_000)))).toBeNull();
    expect(await zapytanieZTokenu("")).toBeNull();
    expect(await zapytanieZTokenu("PCM-2026-00001")).toBeNull();
  });
});
