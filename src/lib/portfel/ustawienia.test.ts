import { describe, expect, it } from "vitest";
import { cenaDoUstalenia, cenaZapytania, doPola, domyslneFaktur, domyslnePortfela, naGrosze, niskieSaldo, poprawnyNip, scalFaktury, scalPortfel, sprawdzFaktury, sprawdzPortfel, stacNaZapytanie, zlote } from "./ustawienia";
import { bladDoladowania } from "./ksiega";
import { operatorPlatnosci } from "./platnosci";
import { atrapaPlatnosciDozwolona, trybDemo } from "./tryb";

describe("ustawienia portfela – bez wymyślonych kwot", () => {
  it("domyślnie rozliczenia i faktury są wyłączone, cena i stawka VAT puste", () => {
    expect(domyslnePortfela.wlaczony).toBe(false);
    expect(domyslnePortfela.cenaZapytaniaGrosze).toBeNull();
    expect(domyslnePortfela.progNiskiegoSaldaGrosze).toBeNull();
    expect(domyslneFaktur.stawkaVatProc).toBeNull();
    expect(Object.values(domyslneFaktur.sprzedawca).every((v) => v === "")).toBe(true);
    expect(scalPortfel(undefined)).toEqual(domyslnePortfela);
    expect(scalFaktury(null)).toEqual(domyslneFaktur);
  });

  it("brak ceny = rozliczenia wyłączone („do ustalenia”), nawet przy włączonym module", () => {
    const u = { ...domyslnePortfela, wlaczony: true };
    expect(cenaZapytania(u, null)).toBeNull();
    expect(zlote(cenaZapytania(u, null))).toBe("do ustalenia");
    expect(stacNaZapytanie(u, null, 0)).toBe(true);
  });

  it("cena za umówione spotkanie do ustalenia w umowie: tylko przy włączonych rozliczeniach i braku ceny firmy i ogólnej", () => {
    expect(cenaDoUstalenia(domyslnePortfela, null)).toBe(false);
    const u = { ...domyslnePortfela, wlaczony: true };
    expect(cenaDoUstalenia(u, null)).toBe(true);
    expect(cenaDoUstalenia(u, 500)).toBe(false);
    expect(cenaDoUstalenia({ ...u, cenaZapytaniaGrosze: 1000 }, null)).toBe(false);
  });

  it("wyłączony moduł ignoruje cenę; cena firmy nadpisuje cenę ogólną", () => {
    expect(cenaZapytania({ ...domyslnePortfela, cenaZapytaniaGrosze: 1000 }, null)).toBeNull();
    const u = { ...domyslnePortfela, wlaczony: true, cenaZapytaniaGrosze: 1000 };
    expect(cenaZapytania(u, null)).toBe(1000);
    expect(cenaZapytania(u, 700)).toBe(700);
  });

  it("blokada ujemnego salda decyduje, czy firma dostaje płatne zapytanie", () => {
    const u = { ...domyslnePortfela, wlaczony: true, cenaZapytaniaGrosze: 1000 };
    expect(stacNaZapytanie(u, null, 999)).toBe(false);
    expect(stacNaZapytanie(u, null, 1000)).toBe(true);
    expect(stacNaZapytanie({ ...u, blokadaUjemnegoSalda: false }, null, -5000)).toBe(true);
  });

  it("próg niskiego salda tylko gdy ustawiony", () => {
    expect(niskieSaldo(domyslnePortfela, -100)).toBe(false);
    expect(niskieSaldo({ ...domyslnePortfela, progNiskiegoSaldaGrosze: 500 }, 499)).toBe(true);
  });

  it("walidacja ustawień", () => {
    expect(sprawdzPortfel({ ...domyslnePortfela, cenaZapytaniaGrosze: 0 })).toMatch(/większą od zera/);
    expect(sprawdzPortfel(domyslnePortfela)).toBeNull();
    expect(sprawdzFaktury({ ...domyslneFaktur, stawkaVatProc: 101 })).toMatch(/Stawka VAT/);
    expect(sprawdzFaktury({ ...domyslneFaktur, sprzedawca: { ...domyslneFaktur.sprzedawca, nip: "1234567890" } })).toMatch(/NIP/);
  });
});

describe("kwoty w groszach", () => {
  it("parsuje polski zapis bez float", () => {
    expect(naGrosze("123,45")).toBe(12345);
    expect(naGrosze("1 234,5")).toBe(123450);
    expect(naGrosze("0.1")).toBe(10);
    expect(naGrosze("19,99 zł")).toBe(1999);
    expect(naGrosze("")).toBeNull();
    expect(naGrosze("1,234")).toBeNaN();
    expect(naGrosze("-5")).toBeNaN();
    expect(naGrosze("-5,50", { ujemne: true })).toBe(-550);
    expect(naGrosze("abc")).toBeNaN();
  });

  it("formatuje i wraca do pola", () => {
    expect(zlote(12345).replace(/\s/g, " ")).toBe("123,45 zł");
    expect(doPola(12345)).toBe("123,45");
    expect(doPola(-5)).toBe("-0,05");
    expect(doPola(null)).toBe("");
  });

  it("NIP z sumą kontrolną", () => {
    expect(poprawnyNip("1111111111")).toBe(true);
    expect(poprawnyNip("111-111-11-11")).toBe(true);
    expect(poprawnyNip("1111111112")).toBe(false);
    expect(poprawnyNip("123")).toBe(false);
  });
});

describe("operator płatności i warunki doładowania", () => {
  it("atrapa tylko przy DEMO_MODE=true albo PLATNOSCI_TRYB=test; w innym razie brak operatora", () => {
    expect(operatorPlatnosci({})).toBeNull();
    expect(operatorPlatnosci({ DEMO_MODE: "false", PLATNOSCI_TRYB: "produkcja" })).toBeNull();
    expect(operatorPlatnosci({ DEMO_MODE: "true" })?.nazwa).toBe("atrapa");
    expect(operatorPlatnosci({ PLATNOSCI_TRYB: "test" })?.testowy).toBe(true);
    expect(trybDemo({ PLATNOSCI_TRYB: "test" })).toBe(false);
    expect(atrapaPlatnosciDozwolona({})).toBe(false);
  });

  it("doładowanie niemożliwe przy wyłączonym module albo bez operatora", () => {
    expect(bladDoladowania({ modulWlaczony: false, atrapaDozwolona: true }, true)).toMatch(/wyłączony/);
    expect(bladDoladowania({ modulWlaczony: true, atrapaDozwolona: false }, true)).toMatch(/brak operatora płatności/);
    expect(bladDoladowania({ modulWlaczony: true, atrapaDozwolona: true }, true)).toBeNull();
  });
});

describe("kwoty BigInt", () => {
  it("formatuje saldo BigInt ponad zakres INTEGER bez float", () => {
    expect(zlote(4_000_000_005n).replace(/\s/g, " ")).toBe("40 000 000,05 zł");
    expect(zlote(-150n).replace(/\s/g, " ")).toBe("-1,50 zł");
    expect(zlote(12345).replace(/\s/g, " ")).toBe("123,45 zł");
  });
  it("blokada i próg niskiego salda działają na BigInt", () => {
    const u = { ...domyslnePortfela, wlaczony: true, cenaZapytaniaGrosze: 500, progNiskiegoSaldaGrosze: 1000 };
    expect(stacNaZapytanie(u, null, 499n)).toBe(false);
    expect(stacNaZapytanie(u, null, 3_000_000_000n)).toBe(true);
    expect(niskieSaldo(u, 999n)).toBe(true);
  });
});
