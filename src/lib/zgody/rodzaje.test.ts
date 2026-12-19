import { describe, expect, it } from "vitest";
import { RODZAJE_TRESCI, UMOWA_INSTALATORA, wersjaDoLogu, wybierzAktualna } from "./rodzaje";

const d = (s: string) => new Date(s);

describe("treści zgód i umowy – wersje", () => {
  it("bez wersji w bazie: zgoda = wersja 1 z kodu, umowa = brak treści (do wgrania)", () => {
    expect(wybierzAktualna("kontakt_telefoniczny", [])).toMatchObject({ wersja: 1, zKodu: true, tresc: expect.stringContaining("kontakt telefoniczny") });
    expect(wybierzAktualna(UMOWA_INSTALATORA, [])).toMatchObject({ wersja: 1, tresc: null });
    expect(wybierzAktualna("nieznana", [])).toBeNull();
  });
  it("najwyższa obowiązująca wersja; przyszła jeszcze nie obowiązuje", () => {
    const w = [
      { wersja: 2, tytul: "T", tresc: "v2", obowiazujeOd: d("2026-01-01") },
      { wersja: 3, tytul: "T", tresc: "v3", obowiazujeOd: d("2027-01-01") },
    ];
    expect(wybierzAktualna("marketing_email", w, d("2026-12-05"))?.tresc).toBe("v2");
    expect(wybierzAktualna("marketing_email", w, d("2027-02-01"))?.wersja).toBe(3);
  });
  it("wersja do logu: tylko istniejąca, inaczej aktualna", () => {
    expect(wersjaDoLogu("2", [1, 2, 3], 3)).toBe(2);
    expect(wersjaDoLogu("9", [1, 2, 3], 3)).toBe(3);
    expect(wersjaDoLogu(null, [1], 1)).toBe(1);
  });
  it("każdy rodzaj zgody ma treść startową; tylko umowa jest pusta", () => {
    expect(RODZAJE_TRESCI.filter((r) => r.domyslna == null).map((r) => r.rodzaj)).toEqual([UMOWA_INSTALATORA]);
  });
});
