import { describe, expect, it } from "vitest";
import { tokenZdjec, zapytanieZTokenu } from "@/lib/pliki/token";
import { WAZNOSC_LINKU_STREFY_DNI, tokenStrefy, zapytanieZTokenuStrefy } from "./token";

describe("token strefy klienta", () => {
  it("podpisany token zwraca identyfikator zapytania", async () => {
    expect(await zapytanieZTokenuStrefy(await tokenStrefy("z123"))).toEqual({ zid: "z123", wersja: 0 });
  });
  it("wygasa po terminie ważności", async () => {
    const t = await tokenStrefy("z123", 0, new Date("2026-01-01T00:00:00Z"));
    expect((await zapytanieZTokenuStrefy(t, new Date(Date.parse("2026-01-01T00:00:00Z") + (WAZNOSC_LINKU_STREFY_DNI - 1) * 86400_000)))?.zid).toBe("z123");
    expect(await zapytanieZTokenuStrefy(t, new Date(Date.parse("2026-01-01T00:00:00Z") + (WAZNOSC_LINKU_STREFY_DNI + 1) * 86400_000))).toBeNull();
  });
  it("token niesie wersję (podbijaną przy anonimizacji)", async () => {
    expect(await zapytanieZTokenuStrefy(await tokenStrefy("z123", 3))).toEqual({ zid: "z123", wersja: 3 });
  });
  it("zmieniony, obcy albo pusty token nie otwiera strefy", async () => {
    const t = await tokenStrefy("z123");
    expect(await zapytanieZTokenuStrefy(t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA"))).toBeNull();
    expect(await zapytanieZTokenuStrefy("demo")).toBeNull();
    expect(await zapytanieZTokenuStrefy(null)).toBeNull();
    expect(await zapytanieZTokenuStrefy("x".repeat(2000))).toBeNull();
  });
  it("token do zdjęć nie otwiera strefy i odwrotnie (osobny cel i klucz)", async () => {
    expect(await zapytanieZTokenuStrefy(await tokenZdjec("z123"))).toBeNull();
    expect(await zapytanieZTokenu(await tokenStrefy("z123"))).toBeNull();
  });
});
