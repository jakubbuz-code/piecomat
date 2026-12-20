import { describe, expect, it } from "vitest";
import {
  bezPrzyjecia, decyzjaRoutingu, domyslnePomostowe, liczoneProby, mozeStracony, oplataPrzy, pozostalo, scalPomostowe, skutekSprzecznosci,
  sprawdzPomostowe, sprawdzTerminSpotkania, stanProb, terminSpotkania, trescSmsPrzydzialu, type ProbaPolaczenia,
} from "./pomostowe";
import { jestNagraniemAtrapy, numerPiecomatu, sekretOperatoraZeSrodowiska } from "./operator";
import { schematZdarzenia } from "./zdarzenia";
import { wskaznikiWiarygodnosci } from "./wskazniki";
import { czasWarszawy } from "@/lib/strefaCzasowa";

const h = (godz: number) => new Date(Date.UTC(2026, 11, 14, 8) + godz * 3_600_000);
const proba = (godz: number, o: Partial<ProbaPolaczenia> = {}): ProbaPolaczenia => ({ rozpoczeto: h(godz), odebrane: false, kierunek: "z_panelu", zakonczona: true, ...o });
const U = { ...domyslnePomostowe, wlaczony: true };

describe("połączenia pomostowe – ustawienia", () => {
  it("domyślnie wyłączone; wartości startowe do potwierdzenia (48 h, 3 próby co 2 h, 3 przekazania, za_spotkanie)", () => {
    expect(domyslnePomostowe).toMatchObject({ wlaczony: false, terminGodz: 48, minProb: 3, odstepProbMin: 120, maksPrzekazan: 3, trybRozliczeniaLeada: "za_spotkanie", okresNagranDni: null });
  });
  it("uszkodzony zapis = domyślne (moduł wyłączony); częściowy – uzupełniony", () => {
    expect(scalPomostowe({ wlaczony: true, terminGodz: "dużo" })).toEqual(domyslnePomostowe);
    expect(scalPomostowe({ wlaczony: true, terminGodz: 24 })).toMatchObject({ wlaczony: true, terminGodz: 24, minProb: 3 });
    expect(scalPomostowe(null)).toEqual(domyslnePomostowe);
  });
  it("walidacja: próg blokady nie niższy niż ostrzeżenia, tryb z listy", () => {
    expect(sprawdzPomostowe({ ...U, progOstrzezenia: 3, progBlokady: 2 })).toMatchObject({ ok: false });
    expect(sprawdzPomostowe({ ...U, trybRozliczeniaLeada: "za_darmo" })).toMatchObject({ ok: false });
    expect(sprawdzPomostowe(U)).toMatchObject({ ok: true });
  });
  it("tryb za_przyjecie zachowuje przyjęcie; pozostałe tryby – bez przyjęcia", () => {
    expect(bezPrzyjecia(U)).toBe(true);
    expect(bezPrzyjecia({ ...U, trybRozliczeniaLeada: "za_przyjecie" })).toBe(false);
    expect(bezPrzyjecia(domyslnePomostowe)).toBe(false);
  });
});

describe("termin 48 h", () => {
  it("liczony zegarowo od przydziału", () => {
    expect(terminSpotkania(h(0), U).getTime() - h(0).getTime()).toBe(48 * 3_600_000);
    expect(terminSpotkania(h(0), { terminGodz: 24 })).toEqual(h(24));
  });
  it("pozostały czas i po terminie", () => {
    expect(pozostalo(h(49), h(0))).toBe("2 d 1 h 0 min");
    expect(pozostalo(h(0), h(1))).toBe("po terminie");
  });
  it("termin spotkania: nie w przeszłości, maks. 90 dni", () => {
    expect(sprawdzTerminSpotkania(h(-2), h(0))).toMatch(/przeszłości/);
    expect(sprawdzTerminSpotkania(h(24 * 91), h(0))).toMatch(/90 dni/);
    expect(sprawdzTerminSpotkania(h(26), h(0))).toBeNull();
  });
});

describe("„kontakt stracony” – min. prób w różnych porach", () => {
  it("kilka kliknięć pod rząd liczy się jako jedna próba; trwające i przychodzące nie są liczone", () => {
    const l = [proba(0), proba(0.5), proba(1.9), proba(2.1), proba(5), proba(6, { zakonczona: false }), proba(9, { kierunek: "przychodzace" })];
    expect(liczoneProby(l, 120)).toEqual([h(0), h(2.1), h(5)]);
  });
  it("3 próby co ≥ 2 h pozwalają na „brak kontaktu”; 2 – nie", () => {
    expect(mozeStracony([proba(0), proba(1)], "brak_kontaktu", "", U)).toMatchObject({ ok: false, blad: expect.stringMatching(/Brakuje: 2/) });
    expect(mozeStracony([proba(0), proba(2), proba(4)], "brak_kontaktu", "", U)).toEqual({ ok: true });
    expect(stanProb([proba(0), proba(2)], U)).toMatchObject({ liczone: 2, brakuje: 1, odebrana: false, nastepnaLiczonaOd: h(4) });
  });
  it("po odebranej rozmowie: powód z listy bez wymogu prób; „inne” wymaga opisu", () => {
    const l = [proba(0, { odebrane: true })];
    expect(mozeStracony(l, "rezygnacja_klienta", "", U)).toEqual({ ok: true });
    expect(mozeStracony(l, "inne", "krótko", U)).toMatchObject({ ok: false });
    expect(mozeStracony(l, "inne", "Klient sprzedał dom, nie planuje inwestycji", U)).toEqual({ ok: true });
  });
  it("powód wymagający rozmowy bez odebranej rozmowy – odmowa; nieznany powód – odmowa", () => {
    expect(mozeStracony([proba(0), proba(2), proba(4)], "rezygnacja_klienta", "", U)).toMatchObject({ ok: false, blad: expect.stringMatching(/odebranej rozmowy/) });
    expect(mozeStracony([], "cokolwiek", "", U)).toMatchObject({ ok: false });
  });
});

describe("sprzeczności", () => {
  it("1 = ostrzeżenie, 2 = blokada (konfigurowalne); bez progu blokady – tylko ostrzeżenie", () => {
    expect(skutekSprzecznosci(0, U)).toBe("brak");
    expect(skutekSprzecznosci(1, U)).toBe("ostrzezenie");
    expect(skutekSprzecznosci(2, U)).toBe("blokada");
    expect(skutekSprzecznosci(5, { progOstrzezenia: 1, progBlokady: null })).toBe("ostrzezenie");
  });
});

describe("tryb rozliczenia leada", () => {
  it("moduł wyłączony = opłata za umówione spotkanie (decyzja 19.12), nie przy przyjęciu ani rozmowie", () => {
    expect(oplataPrzy(domyslnePomostowe, "przyjecie")).toBe(false);
    expect(oplataPrzy(domyslnePomostowe, "spotkanie")).toBe(true);
    expect(oplataPrzy(domyslnePomostowe, "rozmowa", 9999)).toBe(false);
  });
  it("za_spotkanie: tylko przy spotkaniu; za_przyjecie: tylko przy przyjęciu", () => {
    expect([oplataPrzy(U, "przyjecie"), oplataPrzy(U, "spotkanie"), oplataPrzy(U, "rozmowa", 999)]).toEqual([false, true, false]);
    const P = { ...U, trybRozliczeniaLeada: "za_przyjecie" as const };
    expect([oplataPrzy(P, "przyjecie"), oplataPrzy(P, "spotkanie")]).toEqual([true, false]);
  });
  it("za_rozmowe: po rozmowie ≥ N s; bez N (do weryfikacji) – dopiero przy spotkaniu", () => {
    const R = { ...U, trybRozliczeniaLeada: "za_rozmowe" as const, minSekundRozmowy: 60 };
    expect([oplataPrzy(R, "rozmowa", 59), oplataPrzy(R, "rozmowa", 60), oplataPrzy(R, "spotkanie")]).toEqual([false, true, true]);
    expect(oplataPrzy({ ...R, minSekundRozmowy: null }, "rozmowa", 9999)).toBe(false);
  });
});

describe("SMS i routing połączeń przychodzących", () => {
  it("SMS z nazwą firmy i numerem Piecomatu; bez numeru – bez zgadywania", () => {
    expect(trescSmsPrzydzialu("Ciepło\nSp. z o.o.", "+48123456789", true)).toBe("Piecomat: w sprawie Twojego zapytania zadzwoni firma Ciepło Sp. z o.o. z numeru Piecomatu +48123456789. Rozmowy są nagrywane.");
    expect(trescSmsPrzydzialu("X", null, false)).toBe("Piecomat: w sprawie Twojego zapytania zadzwoni firma X z numeru Piecomatu.");
  });
  const z = (o: Partial<Parameters<typeof decyzjaRoutingu>[0][number]>) => ({ id: "z", status: "PRZYDZIELONE", instalatorId: "a", zanonimizowano: null, utworzono: h(0), ...o });
  it("najnowsze aktywne zapytanie → przydzielona firma", () => {
    expect(decyzjaRoutingu([z({ id: "stare", instalatorId: "b", utworzono: h(-100) }), z({ id: "nowe" })])).toEqual({ akcja: "polacz", zapytanieId: "nowe", instalatorId: "a" });
  });
  it("zamknięte, zanonimizowane, bez firmy albo firma zablokowana → konsultant", () => {
    expect(decyzjaRoutingu([z({ status: "WYGRANA" })]).akcja).toBe("konsultant");
    expect(decyzjaRoutingu([z({ zanonimizowano: h(0) })]).akcja).toBe("konsultant");
    expect(decyzjaRoutingu([z({ status: "DO_RECZNEGO_PRZYDZIALU", instalatorId: null })]).akcja).toBe("konsultant");
    expect(decyzjaRoutingu([z({ zablokowana: true })])).toEqual({ akcja: "konsultant", powod: "przydziały firmy zablokowane" });
    expect(decyzjaRoutingu([]).akcja).toBe("konsultant");
  });
});

describe("operator i webhook", () => {
  it("NUMER_PIECOMATU: normalizacja; brak albo błędny = null (do weryfikacji)", () => {
    expect(numerPiecomatu({ NUMER_PIECOMATU: "12 345 67 89" })).toBe("+48123456789");
    expect(numerPiecomatu({ NUMER_PIECOMATU: "+48 123-456-789" })).toBe("+48123456789");
    expect(numerPiecomatu({})).toBeNull();
    expect(numerPiecomatu({ NUMER_PIECOMATU: "123" })).toBeNull();
  });
  it("OPERATOR_POLACZEN_SEKRET: min. 16 znaków", () => {
    expect(sekretOperatoraZeSrodowiska({ OPERATOR_POLACZEN_SEKRET: "krotki" })).toBeNull();
    expect(sekretOperatoraZeSrodowiska({ OPERATOR_POLACZEN_SEKRET: "0123456789abcdef" })).toBe("0123456789abcdef");
  });
  it("zdarzenie z URL nagrania: tylko https albo znacznik atrapy", () => {
    const b = { idPolaczenia: "atrapa-1", status: "ZAKONCZONE", kiedy: new Date().toISOString(), czasSekund: 30 };
    expect(schematZdarzenia.safeParse({ ...b, nagranieUrl: "https://operator.example/n/1.mp3" }).success).toBe(true);
    expect(schematZdarzenia.safeParse({ ...b, nagranieUrl: "atrapa:nagranie/atrapa-1" }).success).toBe(true);
    expect(schematZdarzenia.safeParse({ ...b, nagranieUrl: "http://operator.example/n/1.mp3" }).success).toBe(false);
    expect(schematZdarzenia.safeParse({ ...b, nagranieUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(jestNagraniemAtrapy("atrapa:nagranie/x")).toBe(true);
  });
  it("datetime-local w czasie polskim (zima UTC+1, lato UTC+2)", () => {
    expect(czasWarszawy("2026-12-20T10:00")?.toISOString()).toBe("2026-12-20T09:00:00.000Z");
    expect(czasWarszawy("2027-07-01T10:30")?.toISOString()).toBe("2027-07-01T08:30:00.000Z");
    expect(czasWarszawy("2026-12-20 10:00")).toBeNull();
    expect(czasWarszawy("2026-12-20T25:00")).toBeNull();
  });
});

describe("wskaźniki wiarygodności", () => {
  it("odsetki, czas do pierwszej próby, średnia prób, wizyty i sprzeczności", () => {
    const przydzialy = [
      { id: "p1", instalatorId: "a", przydzielono: h(0), wynik: "SPOTKANIE" },
      { id: "p2", instalatorId: "a", przydzielono: h(0), wynik: "STRACONY" },
      { id: "p3", instalatorId: "a", przydzielono: h(0), wynik: "WYGASLY" },
      { id: "p4", instalatorId: "a", przydzielono: h(0), wynik: "AKTYWNY" },
    ];
    const polaczenia = [
      { instalatorId: "a", przydzialId: "p1", rozpoczeto: h(1), kierunek: "z_panelu" },
      { instalatorId: "a", przydzialId: "p2", rozpoczeto: h(3), kierunek: "z_panelu" },
      { instalatorId: "a", przydzialId: "p2", rozpoczeto: h(5), kierunek: "z_panelu" },
      { instalatorId: "a", przydzialId: "p2", rozpoczeto: h(7), kierunek: "z_panelu" },
      { instalatorId: "a", przydzialId: "p1", rozpoczeto: h(2), kierunek: "przychodzace" },
    ];
    const [w] = wskaznikiWiarygodnosci(przydzialy, polaczenia, [{ instalatorId: "a", wynik: "SPOTKANIE_UMOWIONE", wizytaPotwierdzona: true }], [{ instalatorId: "a" }]);
    expect(w).toMatchObject({ zakonczone: 3, spotkania: 1, odsetekSpotkan: 33, straconych: 1, odsetekStraconych: 33, wygaslych: 1, sredniCzasDoPierwszejProbyMin: 120, sprzecznosci: 1, wizytyPotwierdzone: 1, odsetekPotwierdzen: 100 });
    // Próby: p1 = 1, p2 = 3, p3 = 0 (wygasły bez prób) → średnio 1,3.
    expect(w.sredniaProb).toBe(1.3);
  });
  it("brak danych = null, nie zero procent", () => {
    const [w] = wskaznikiWiarygodnosci([{ id: "p", instalatorId: "b", przydzielono: h(0), wynik: "AKTYWNY" }], [], [], []);
    expect(w).toMatchObject({ odsetekSpotkan: null, sredniCzasDoPierwszejProbyMin: null, odsetekPotwierdzen: null });
  });
});
