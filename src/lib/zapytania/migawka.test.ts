import { describe, expect, it } from "vitest";
import { zbudujZestaw } from "@/lib/zestawy";
import { regulySchematowPokazowe as schematy } from "@/lib/silnik/schematy";
import type { WierszStawki } from "@/lib/cenniki/wybor";
import type { WynikDoboru } from "@/lib/dobor";
import { POWOD_BEZ_MOCY, POWOD_BEZ_URZADZENIA, POWOD_BEZ_ZESTAWU, POWOD_WYBRANY_PRODUKT, zbudujMigawke } from "./migawka";

const od = new Date("2026-01-01");
const reg = (pozycja: string, kwota: number): WierszStawki => ({ pozycja, kwota, instalatorId: null, woj: "małopolskie", powiat: null, obowiazujeOd: od, demo: true });
const stawki = [reg("demontaz", 900), reg("montaz_kociol", 2800), reg("przylaczenie", 1200), reg("uruchomienie", 600), reg("wklad", 1800)];
const wynik = (mocKw: number | null) => ({ mocKw, zakresWskaznikowyKw: [10, 14], doWeryfikacji: mocKw == null } as unknown as WynikDoboru);
const zestaw = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "bez_wkladu", stawki, schematy })!;

describe("migawka wartości leada (AUD-025)", () => {
  it("zestaw z silnika: BOM, suma, cennik, komin i szacunek dotacji – nie null", () => {
    const m = zbudujMigawke({ wynik: wynik(14), zestaw, kategoria: "kociol-pellet", produkt: null });
    expect(m.mocKw).toBe(14);
    expect(m.produktSlug).toBe(zestaw.produkt.slug);
    expect(m.bom).toBe(zestaw.bom);
    expect(m.bom!.length).toBeGreaterThan(1);
    expect(m.wycena).toMatchObject({ sumaBrutto: zestaw.suma, cennik: zestaw.cennikMontazu, kompletny: zestaw.kompletny });
    expect(m.dotacja).toMatchObject({ program: "Czyste Powietrze", status: zestaw.szacunekDotacji.status });
  });
  it("klient wskazał inne urządzenie niż zestaw silnika: jedna pozycja BOM, montaż do weryfikacji (bez dopowiadania)", () => {
    const p = { slug: "inny-model", producent: "Firma", model: "X 12", kategoria: "kociol-pellet", cenaBrutto: 15000, demo: false };
    const m = zbudujMigawke({ wynik: wynik(14), zestaw, kategoria: "kociol-pellet", produkt: p });
    expect(m.bom).toEqual([{ nazwa: "Firma X 12", ilosc: 1, jednostka: "szt.", cena: 15000, rodzaj: "urzadzenie", demo: false, slug: "inny-model" }]);
    expect(m.wycena).toEqual({ sumaBrutto: null, cennik: null, kompletny: false, doWeryfikacji: [POWOD_WYBRANY_PRODUKT] });
    expect(m.dotacja).toBeNull();
  });
  it("brak mocy / brak urządzenia / brak wyboru: null z powodem „do weryfikacji”", () => {
    expect(zbudujMigawke({ wynik: wynik(null), zestaw: null, kategoria: "kociol-pellet", produkt: null }).wycena.doWeryfikacji).toEqual([POWOD_BEZ_MOCY]);
    expect(zbudujMigawke({ wynik: wynik(30), zestaw: null, kategoria: "kociol-pellet", produkt: null }).wycena.doWeryfikacji).toEqual([POWOD_BEZ_URZADZENIA]);
    const bez = zbudujMigawke({ wynik: null, zestaw: null, kategoria: null, produkt: null });
    expect(bez).toMatchObject({ mocKw: null, bom: null, wynikDoboru: null, wycena: { sumaBrutto: null, doWeryfikacji: [POWOD_BEZ_ZESTAWU] } });
  });
});
