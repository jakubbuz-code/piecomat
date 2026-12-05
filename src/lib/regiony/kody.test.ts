import { describe, expect, it } from "vitest";
import { normalizujKod, parsujPlikKodow } from "./kody";

describe("kody pocztowe – import", () => {
  it("normalizuje kod", () => {
    expect(normalizujKod(" 32-020 ")).toBe("32-020");
    expect(normalizujKod("32020")).toBe("32-020");
    expect(normalizujKod("3202")).toBeNull();
  });
  it("parsuje poprawny plik, strefa pusta = null (do weryfikacji)", () => {
    const { wiersze, bledy } = parsujPlikKodow("kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo;strefa_klimatyczna\n32-020;1219054;Wieliczka;wielicki;Małopolskie;\n");
    expect(bledy).toEqual([]);
    expect(wiersze).toEqual([{ kod: "32-020", terytGminy: "1219054", gmina: "Wieliczka", powiat: "wielicki", wojewodztwo: "małopolskie", strefa: null }]);
  });
  it("odrzuca zły nagłówek i błędne wiersze z numerem wiersza", () => {
    expect(parsujPlikKodow("kod;gmina\n").bledy[0].wiersz).toBe(1);
    const { wiersze, bledy } = parsujPlikKodow("kod_pocztowy,teryt_gminy,gmina,powiat,wojewodztwo\nxx,1219054,A,B,C\n32-020,12,A,B,C\n32-020,1219054,A,B,C,9\n");
    expect(wiersze).toHaveLength(0);
    expect(bledy.map((b) => b.wiersz)).toEqual([2, 3, 4]);
  });
});
