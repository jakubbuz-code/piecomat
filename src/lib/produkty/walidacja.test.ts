import { describe, expect, it } from "vitest";
import { brakiDoZatwierdzenia, schematProduktu } from "@/lib/produkty/walidacja";

const baza = { klasa: "", moc: "", mocMin: "", mocMax: "", gwarancja: "", wymaganiaGwarancji: "", listaZum: "NIEZNANE", ekoprojekt: "NIEZNANE", wymaga3Faz: "NIEZNANE", opis: "", zalety: "", wady: "", sourceUrl: "", cena: "", zrodloCeny: "" };

describe("walidacja produktu", () => {
  it("puste pola dają null, nie zero", () => {
    const w = schematProduktu.parse(baza);
    expect(w.moc).toBeNull();
    expect(w.cena).toBeNull();
    expect(w.sourceUrl).toBeNull();
  });
  it("cena wymaga źródła", () => {
    expect(schematProduktu.safeParse({ ...baza, cena: "19990" }).success).toBe(false);
    expect(schematProduktu.safeParse({ ...baza, cena: "19990", zrodloCeny: "Hydro-Term" }).success).toBe(true);
  });
  it("odrzuca ujemne i nieliczbowe wartości", () => {
    expect(schematProduktu.safeParse({ ...baza, moc: "-3" }).success).toBe(false);
    expect(schematProduktu.safeParse({ ...baza, moc: "abc" }).success).toBe(false);
    expect(schematProduktu.parse({ ...baza, moc: "12,5" }).moc).toBe(12.5);
  });
  it("nie można zatwierdzić bez źródeł", () => {
    expect(brakiDoZatwierdzenia({ sourceUrl: null, wymagania: [] })).toHaveLength(1);
    const braki = brakiDoZatwierdzenia({ sourceUrl: "https://x.pl/karta.pdf", wymagania: [
      { klucz: "wklad", poziom: "MUSI", wartosc: "kwasoodporny", sourceUrl: null, stronaDokumentu: null },
      { klucz: "ciag", poziom: "DO_WERYFIKACJI", wartosc: null, sourceUrl: null, stronaDokumentu: null },
    ] });
    expect(braki).toHaveLength(2);
  });
  it("kompletne źródła pozwalają zatwierdzić", () => {
    expect(brakiDoZatwierdzenia({ sourceUrl: "https://x.pl/k.pdf", wymagania: [
      { klucz: "wklad", poziom: "MUSI", wartosc: "kwasoodporny", sourceUrl: "https://x.pl/dtr.pdf", stronaDokumentu: 14 },
      { klucz: "czopuch", poziom: "NIE_DOTYCZY", wartosc: null, sourceUrl: null, stronaDokumentu: null },
    ] })).toEqual([]);
  });
});
