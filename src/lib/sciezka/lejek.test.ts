import { describe, expect, it } from "vitest";
import { raportLejka, rozpoznajZdarzenie, zdarzenieZTresci } from "./lejek";

describe("zdarzenia lejka – nazwy publiczne", () => {
  it("mapuje nazwy klienta na etapy, kroki przewodnika z numerem", () => {
    expect(rozpoznajZdarzenie("przewodnik_start")).toEqual({ etap: "PRZEWODNIK_START", krok: null });
    expect(rozpoznajZdarzenie("przewodnik_krok_3")).toEqual({ etap: "PRZEWODNIK_KROK", krok: 3 });
    expect(rozpoznajZdarzenie("klik_gdzie_kupic")).toEqual({ etap: "KLIK_GDZIE_KUPIC", krok: null });
    expect(rozpoznajZdarzenie("karta_domu_pdf")?.etap).toBe("KARTA_DOMU_PDF");
  });
  it("odrzuca nieznane nazwy, kroki spoza zakresu i zdarzenia zapisywane tylko przez serwer", () => {
    expect(rozpoznajZdarzenie("przewodnik_krok_0")).toBeNull();
    expect(rozpoznajZdarzenie("przewodnik_krok_99")).toBeNull();
    expect(rozpoznajZdarzenie("zapytanie_wyslane")).toBeNull();
    expect(rozpoznajZdarzenie("PRZYJETE")).toBeNull();
  });
  it("treść żądania: nowy format z przebiegiem i kanałem, stary format { etap } nadal działa", () => {
    expect(zdarzenieZTresci({ nazwa: "przewodnik_krok_2", przebieg: "abcdefghij0123456789", kanal: "wyszukiwarka" }))
      .toMatchObject({ etap: "PRZEWODNIK_KROK", krok: 2, przebieg: "abcdefghij0123456789", kanal: "wyszukiwarka" });
    expect(zdarzenieZTresci({ etap: "WYNIK", kategoria: "kociol-pellet" })).toMatchObject({ etap: "WYNIK", kategoria: "kociol-pellet" });
  });
  it("bez danych osobowych: dodatkowe pola, zły przebieg albo nieznany kanał = odrzucenie", () => {
    expect(zdarzenieZTresci({ nazwa: "przewodnik_start", email: "a@b.pl" })).toBeNull();
    expect(zdarzenieZTresci({ nazwa: "przewodnik_start", przebieg: "Jan Kowalski" })).toBeNull();
    expect(zdarzenieZTresci({ nazwa: "przewodnik_start", kanal: "gclid123" })).toBeNull();
    expect(zdarzenieZTresci({ nazwa: "przewodnik_start", kategoria: "<script>" })).toBeNull();
  });
});

describe("raport lejka", () => {
  it("kolejność etapów, kroki po starcie, procent z unikalnych przebiegów względem startu", () => {
    const r = raportLejka([
      { etap: "ZAPYTANIE", krok: null, zdarzenia: 5, przebiegi: 5 },
      { etap: "PRZEWODNIK_KROK", krok: 2, zdarzenia: 70, przebiegi: 60 },
      { etap: "PRZEWODNIK_START", krok: null, zdarzenia: 120, przebiegi: 100 },
      { etap: "PRZEWODNIK_KROK", krok: 1, zdarzenia: 90, przebiegi: 80 },
    ]);
    expect(r.map((w) => w.nazwa)).toEqual(["Przewodnik: start", "Przewodnik: krok 1", "Przewodnik: krok 2", "Zapytanie"]);
    expect(r.map((w) => w.procentStartu)).toEqual([100, 80, 60, 5]);
  });
  it("bez startu przewodnika procent = null (nie dzielimy przez zero)", () => {
    expect(raportLejka([{ etap: "WYNIK", krok: null, zdarzenia: 3, przebiegi: 3 }])[0].procentStartu).toBeNull();
  });
});
