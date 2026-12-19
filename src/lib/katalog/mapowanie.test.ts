import { describe, expect, it } from "vitest";
import { mapujKategorie, mapujOsprzet, mapujProdukt, type ProduktZBazy } from "./mapowanie";

const d = (v: number) => ({ toNumber: () => v });
const baza = (nad: Partial<ProduktZBazy> = {}): ProduktZBazy => ({
  slug: "x", model: "M", demo: false, status: "DO_WERYFIKACJI", klasa: null, mocNominalnaKw: null, mocMinKw: null, mocMaxKw: null, gwarancjaLata: null,
  listaZum: "NIEZNANE", ekoprojekt: "NIEZNANE", wymaga3Faz: "NIEZNANE", atrybuty: null, opis: null, zalety: [], wady: [],
  producent: { nazwa: "P", licencjaZdjec: "CZERWONY" }, kategoria: { slug: "kociol-pellet" }, dokumenty: [], grafiki: [], wymaganiaKominowe: [], ...nad,
});

describe("katalog z bazy – mapowanie", () => {
  it("produkt bez danych: wszystko null / nieznane, bez ceny i bez zdjęcia", () => {
    const p = mapujProdukt(baza(), { brutto: null, zrodlo: "x" });
    expect(p).toMatchObject({ mocKw: null, zakresMocy: null, cenaBrutto: null, zrodloCeny: null, listaZum: "nieznane", klasa: null, ocena: null, zdjecie: null, status: "do_weryfikacji" });
  });

  it("zdjęcie tylko z licencją zielony; żółta i czerwona = placeholder", () => {
    const g = (licencja: string) => ({ url: `https://x/${licencja}.jpg`, licencja, wlasciciel: "Producent" });
    expect(mapujProdukt(baza({ grafiki: [g("ZOLTY"), g("CZERWONY")] }), { brutto: null, zrodlo: null }).zdjecie).toBeNull();
    const p = mapujProdukt(baza({ grafiki: [g("ZOLTY"), g("ZIELONY")] }), { brutto: null, zrodlo: null });
    expect(p.zdjecie).toEqual({ url: "https://x/ZIELONY.jpg", wlasciciel: "Producent" });
    expect(p.licencjaZdjec).toBe("zielony");
  });

  it("liczby, enumy, wymagania kominowe ze źródłem i dokumenty", () => {
    const p = mapujProdukt(baza({
      klasa: "PREMIUM", mocNominalnaKw: d(16), mocMinKw: d(4.8), mocMaxKw: d(16), listaZum: "TAK", status: "ZWERYFIKOWANE", atrybuty: { sprawnosc: 91, x: { zagniezdzone: 1 }, pusty: "" },
      wymaganiaKominowe: [
        { klucz: "wklad", wartosc: "kwasoodporny", jednostka: null, poziom: "MUSI", sourceUrl: "https://p/dtr.pdf", stronaDokumentu: 12, dataZrodla: new Date("2026-11-01T00:00:00Z") },
        { klucz: "ciag", wartosc: null, jednostka: "Pa", poziom: "DO_WERYFIKACJI", sourceUrl: null, stronaDokumentu: null, dataZrodla: null },
      ],
      dokumenty: [{ rodzaj: "dtr", nazwa: "DTR", url: "https://p/dtr.pdf" }],
    }), { brutto: 12345, zrodlo: "reczna" });
    expect(p).toMatchObject({ klasa: "premium", mocKw: 16, zakresMocy: [4.8, 16], cenaBrutto: 12345, zrodloCeny: "reczna", listaZum: "tak", status: "zweryfikowane" });
    expect(p.atrybuty).toEqual({ sprawnosc: 91, pusty: null });
    expect(p.wymogiKominowe[0]).toEqual({ klucz: "wklad", etykieta: "Wkład kominowy", wartosc: "kwasoodporny", poziom: "musi", zrodlo: { url: "https://p/dtr.pdf", strona: 12, data: "2026-11-01" } });
    expect(p.wymogiKominowe[1]).toMatchObject({ wartosc: null, poziom: "do_weryfikacji" });
    expect(p.wymogiKominowe[1]).not.toHaveProperty("zrodlo");
    expect(p.dokumenty).toEqual([{ rodzaj: "DTR / instrukcja montażu", nazwa: "DTR", url: "https://p/dtr.pdf" }]);
  });

  it("osprzęt wymaga rodzaju i klasy; kategoria bierze poziom z bazy", () => {
    expect(mapujOsprzet(baza({ klasa: "SREDNIA" }), 10)).toBeNull();
    expect(mapujOsprzet(baza({ klasa: "SREDNIA", atrybuty: { rodzaj: "bufor", pojemnoscL: 500 } }), null)).toMatchObject({ rodzaj: "bufor", pojemnoscL: 500, cenaBrutto: null, jednostka: "szt." });
    expect(mapujKategorie({ slug: "a", nazwa: "A", poziom: "A", sprzedazBezMontazu: true }, { grupa: "G", ikona: "i", opisKrotki: "o" })).toEqual({ slug: "a", nazwa: "A", poziom: "A", sprzedazBezMontazu: true, grupa: "G", ikona: "i", opisKrotki: "o" });
    expect(mapujKategorie({ slug: "b", nazwa: "B", poziom: "B", sprzedazBezMontazu: false }).grupa).toBe("Inne");
  });
});
