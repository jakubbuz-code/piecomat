import { describe, expect, it } from "vitest";
import { ODPOWIEDZI, poprawnaOdpowiedz, poprawnyToken, skutekOdpowiedzi, stanPotwierdzenia, trescEmailaPotwierdzenia, trescSmsPotwierdzenia, WAZNOSC_POTWIERDZENIA_GODZ, wskaznikiPotwierdzen, wygasaPotwierdzenie } from "./potwierdzenie";
import { wskaznikiWiarygodnosci } from "./wskazniki";

describe("potwierdzenie przez klienta – skutki odpowiedzi", () => {
  it("po spotkaniu: TAK – bez sporu, opłata nie wstrzymana", () => {
    expect(skutekOdpowiedzi("spotkanie", "tak_termin", true)).toEqual({ spor: false, podejrzenieObejscia: false, wstrzymajOplate: false, doNadzoru: false });
  });
  it("po spotkaniu: NIE (inny termin / nikt nie dzwonił) – spór, zgłoszenie do nadzoru, wstrzymanie opłaty gdy naliczana", () => {
    for (const odp of ["inny_termin", "nikt_nie_dzwonil"]) {
      expect(skutekOdpowiedzi("spotkanie", odp, true)).toEqual({ spor: true, podejrzenieObejscia: false, wstrzymajOplate: true, doNadzoru: true });
      expect(skutekOdpowiedzi("spotkanie", odp, false).wstrzymajOplate).toBe(false);
    }
  });
  it("po „kontakt stracony”: „umówiliśmy się” – podejrzenie obejścia; pozostałe odpowiedzi bez flagi", () => {
    expect(skutekOdpowiedzi("stracony", "umowilismy_sie", true)).toEqual({ spor: false, podejrzenieObejscia: true, wstrzymajOplate: false, doNadzoru: true });
    expect(skutekOdpowiedzi("stracony", "rozmawialismy", true).doNadzoru).toBe(false);
    expect(skutekOdpowiedzi("stracony", "brak_kontaktu", true).doNadzoru).toBe(false);
  });
  it("odpowiedź musi pasować do rodzaju pytania", () => {
    expect(poprawnaOdpowiedz("spotkanie", "tak_termin")).toBe(true);
    expect(poprawnaOdpowiedz("spotkanie", "umowilismy_sie")).toBe(false);
    expect(poprawnaOdpowiedz("stracony", "brak_kontaktu")).toBe(true);
    expect(poprawnaOdpowiedz("inny", "tak_termin")).toBe(false);
    expect(poprawnaOdpowiedz("spotkanie", "toString")).toBe(false);
    expect(Object.keys(ODPOWIEDZI.spotkanie)).toHaveLength(3);
  });
});

describe("token – jednorazowy i wygasa", () => {
  const wyslano = new Date("2026-12-20T10:00:00Z");
  const wygasa = wygasaPotwierdzenie(wyslano);
  it("wygasa po stałym czasie", () => {
    expect(wygasa.getTime() - wyslano.getTime()).toBe(WAZNOSC_POTWIERDZENIA_GODZ * 3_600_000);
  });
  it("stan: aktywne → wygasło; po odpowiedzi – odpowiedziano (niezależnie od czasu)", () => {
    expect(stanPotwierdzenia({ wygasa, odpowiedziano: null }, new Date(wygasa.getTime() - 1))).toBe("aktywne");
    expect(stanPotwierdzenia({ wygasa, odpowiedziano: null }, wygasa)).toBe("wygaslo");
    expect(stanPotwierdzenia({ wygasa, odpowiedziano: wyslano }, new Date(wyslano.getTime() + 1))).toBe("odpowiedziano");
  });
  it("format tokenu", () => {
    expect(poprawnyToken("a".repeat(43))).toBe(true);
    expect(poprawnyToken("krotki")).toBe(false);
    expect(poprawnyToken("a".repeat(42) + "/")).toBe(false);
  });
});

describe("treści SMS i e-maila", () => {
  it("SMS po spotkaniu zawiera link i nazwę firmy bez znaków nowej linii", () => {
    const t = trescSmsPotwierdzenia("spotkanie", "Firma\nX", "https://piecomat.pl/potwierdz/abc");
    expect(t).toContain("Potwierdź termin");
    expect(t).toContain("Firma X");
    expect(t).toContain("https://piecomat.pl/potwierdz/abc");
  });
  it("e-mail po „kontakt stracony” pyta o kontakt firmy", () => {
    const e = trescEmailaPotwierdzenia({ rodzaj: "stracony", numer: "PC-1", imie: "Anna", firma: "Termo", termin: null, link: "L" });
    expect(e.temat).toContain("Czy firma Termo kontaktowała się z Tobą?");
    expect(e.tekst).toContain("L");
  });
});

describe("wskaźniki potwierdzeń", () => {
  const lista = [
    { instalatorId: "a", rodzaj: "spotkanie", odpowiedz: "tak_termin", spor: false, podejrzenieObejscia: false },
    { instalatorId: "a", rodzaj: "spotkanie", odpowiedz: "nikt_nie_dzwonil", spor: true, podejrzenieObejscia: false },
    { instalatorId: "a", rodzaj: "spotkanie", odpowiedz: null, spor: false, podejrzenieObejscia: false },
    { instalatorId: "a", rodzaj: "stracony", odpowiedz: "umowilismy_sie", spor: false, podejrzenieObejscia: true },
    { instalatorId: "b", rodzaj: "spotkanie", odpowiedz: "tak_termin", spor: false, podejrzenieObejscia: false },
  ];
  it("odsetek potwierdzonych spotkań liczony tylko z odpowiedzi; spory i podejrzenia obejścia", () => {
    expect(wskaznikiPotwierdzen(lista, "a")).toEqual({ spotkaniaPotwierdzone: 1, spotkaniaZOdpowiedzia: 2, odsetekPotwierdzonychSpotkan: 50, spory: 1, podejrzeniaObejscia: 1 });
    expect(wskaznikiPotwierdzen([], "a").odsetekPotwierdzonychSpotkan).toBeNull();
  });
  it("wskaźniki wiarygodności zawierają potwierdzenia (także firma tylko z potwierdzeniami)", () => {
    const w = wskaznikiWiarygodnosci([], [], [], [], lista);
    expect(w.find((x) => x.instalatorId === "b")?.odsetekPotwierdzonychSpotkan).toBe(100);
    expect(w.find((x) => x.instalatorId === "a")?.podejrzeniaObejscia).toBe(1);
    expect(wskaznikiWiarygodnosci([], [], [], [])).toEqual([]);
  });
});
