import { describe, expect, it } from "vitest";
import { dataPolska, kwotyZBrutto, mozliwePrzejscie, numerFaktury, seriaFaktury, type DaneFakturyKsef } from "./faktury";
import { atrapaKsef, bledyFaktury } from "./ksef";

// Stawki w testach są parametrami wejściowymi funkcji, nie wartościami konfiguracji aplikacji.
describe("kwoty faktury z brutto", () => {
  it("netto + VAT = brutto dla różnych stawek i kwot", () => {
    for (const s of [0, 5, 8, 23, 37]) {
      for (const b of [1, 99, 100, 12345, 999_999]) {
        const k = kwotyZBrutto(b, s);
        expect(k.nettoGrosze + k.vatGrosze).toBe(b);
        expect(Number.isInteger(k.vatGrosze)).toBe(true);
      }
    }
  });

  it("zaokrągla VAT do grosza (połowa w górę)", () => {
    // 100 zł brutto, stawka 10%: VAT = 10000 × 10 / 110 = 909,09 → 909
    expect(kwotyZBrutto(10000, 10)).toEqual({ nettoGrosze: 9091, vatGrosze: 909, bruttoGrosze: 10000 });
    // stawka 0 → bez VAT
    expect(kwotyZBrutto(500, 0)).toEqual({ nettoGrosze: 500, vatGrosze: 0, bruttoGrosze: 500 });
  });

  it("odrzuca niepoprawne dane", () => {
    expect(() => kwotyZBrutto(0, 10)).toThrow();
    expect(() => kwotyZBrutto(1.5, 10)).toThrow();
    expect(() => kwotyZBrutto(100, -1)).toThrow();
  });
});

describe("numeracja i statusy", () => {
  it("numer z rokiem i kolejnym numerem", () => {
    expect(numerFaktury(2026, 7)).toBe("FV/2026/00007");
  });
  it("faktury z płatności testowych mają osobną serię TEST", () => {
    expect(seriaFaktury(true)).toBe("TEST");
    expect(seriaFaktury(false)).toBe("FV");
    expect(numerFaktury(2026, 3, seriaFaktury(true))).toBe("TEST/2026/00003");
  });
  it("data i rok w strefie Europe/Warsaw (31.12 23:30 PL i 1.01 00:30 PL)", () => {
    expect(dataPolska(new Date("2026-12-31T22:30:00Z"))).toEqual({ rok: 2026, iso: "2026-12-31" }); // 23:30 PL
    expect(dataPolska(new Date("2026-12-31T23:30:00Z"))).toEqual({ rok: 2027, iso: "2027-01-01" }); // 00:30 PL
    expect(dataPolska(new Date("2026-06-30T22:30:00Z"))).toEqual({ rok: 2026, iso: "2026-07-01" }); // czas letni, UTC+2
  });
  it("robocza → wysłana → przyjęta / odrzucona; przyjęta jest ostateczna", () => {
    expect(mozliwePrzejscie("ROBOCZA", "WYSLANA")).toBe(true);
    expect(mozliwePrzejscie("ROBOCZA", "PRZYJETA")).toBe(false);
    expect(mozliwePrzejscie("WYSLANA", "PRZYJETA")).toBe(true);
    expect(mozliwePrzejscie("WYSLANA", "ODRZUCONA")).toBe(true);
    expect(mozliwePrzejscie("PRZYJETA", "ODRZUCONA")).toBe(false);
  });
});

describe("atrapa KSeF", () => {
  const f: DaneFakturyKsef = {
    numer: "FV/2026/00001", dataWystawienia: new Date("2026-12-06T10:00:00Z"),
    sprzedawca: { nazwa: "Sprzedawca testowy", nip: "1111111111", adres: "ul. Testowa 1", rachunek: "" },
    nabywca: { nazwa: "Firma testowa", nip: "1111111111", adres: null },
    pozycje: [{ nazwa: "Doładowanie", ilosc: 1, bruttoGrosze: 10000 }], stawkaVatProc: 10, kwoty: kwotyZBrutto(10000, 10),
  };

  it("przyjmuje poprawną fakturę i nadaje numer oznaczony jako ATRAPA (deterministycznie)", async () => {
    const { numerReferencyjny } = await atrapaKsef.wyslij(f);
    const s = await atrapaKsef.status(numerReferencyjny, f);
    expect(s.status).toBe("PRZYJETA");
    if (s.status === "PRZYJETA") expect(s.numerKsef).toMatch(/^1111111111-20261206-ATRAPA-[0-9A-F]{12}$/);
    expect((await atrapaKsef.wyslij(f)).numerReferencyjny).toBe(numerReferencyjny);
  });

  it("numer KSeF atrapy zawiera datę wystawienia w strefie polskiej", async () => {
    const g = { ...f, dataWystawienia: new Date("2026-12-31T23:30:00Z") }; // 1.01.2027 00:30 w Polsce
    const s = await atrapaKsef.status((await atrapaKsef.wyslij(g)).numerReferencyjny, g);
    if (s.status !== "PRZYJETA") throw new Error("oczekiwano przyjęcia");
    expect(s.numerKsef).toMatch(/^1111111111-20270101-ATRAPA-/);
  });

  it("odrzuca fakturę z błędnym NIP nabywcy", async () => {
    const zla = { ...f, nabywca: { ...f.nabywca, nip: "1111111112" } };
    expect(bledyFaktury(zla)).toContain("niepoprawny NIP nabywcy");
    const s = await atrapaKsef.status((await atrapaKsef.wyslij(zla)).numerReferencyjny, zla);
    expect(s.status).toBe("ODRZUCONA");
  });
});
