import { describe, expect, it } from "vitest";
import { konfliktyKodow, normalizujKod, parsujPlikKodow } from "./kody";

describe("kody pocztowe – import", () => {
  it("normalizuje kod", () => {
    expect(normalizujKod(" 32-020 ")).toBe("32-020");
    expect(normalizujKod("32020")).toBe("32-020");
    expect(normalizujKod("3202")).toBeNull();
  });
  it("parsuje poprawny plik, strefa pusta = null (do weryfikacji)", () => {
    const { wiersze, bledy } = parsujPlikKodow("kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo;strefa_klimatyczna\n32-020;1219054;Wieliczka;wielicki;Małopolskie;\n");
    expect(bledy).toEqual([]);
    expect(wiersze).toEqual([{ kod: "32-020", terytGminy: "1219054", gmina: "Wieliczka", powiat: "wielicki", wojewodztwo: "małopolskie", strefa: null, linia: 2 }]);
  });
  it("odrzuca zły nagłówek i błędne wiersze z numerem wiersza", () => {
    expect(parsujPlikKodow("kod;gmina\n").bledy[0].wiersz).toBe(1);
    const { wiersze, bledy } = parsujPlikKodow("kod_pocztowy,teryt_gminy,gmina,powiat,wojewodztwo\nxx,1219054,A,B,C\n32-020,12,A,B,C\n32-020,1219054,A,B,C,9\n");
    expect(wiersze).toHaveLength(0);
    expect(bledy.map((b) => b.wiersz)).toEqual([2, 3, 4]);
  });
  it("numer linii pliku w błędach także przy pustych liniach", () => {
    const { wiersze, bledy } = parsujPlikKodow("kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo\n\n\n32-020;1219054;A;B;C\n\nxx;1219054;A;B;C\n");
    expect(wiersze[0].linia).toBe(4);
    expect(bledy).toEqual([{ wiersz: 6, blad: expect.stringMatching(/Niepoprawny kod/) }]);
  });
  it("ten sam kod z różnymi TERYT = konflikt (niemapowany); ten sam TERYT dwa razy – bez konfliktu", () => {
    const { wiersze } = parsujPlikKodow("kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo\n32-020;1219054;A;B;C\n32-020;1219065;D;B;C\n32-021;1219054;A;B;C\n32-021;1219054;A;B;C\n");
    const k = konfliktyKodow(wiersze);
    expect(k.konflikty).toEqual([{ kod: "32-020", teryty: ["1219054", "1219065"], linie: [2, 3] }]);
    expect(k.jednoznaczne.map((w) => w.kod)).toEqual(["32-021"]);
  });
});
