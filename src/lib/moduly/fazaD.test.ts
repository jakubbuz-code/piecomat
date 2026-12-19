import { describe, expect, it } from "vitest";
import { domyslneFinansowania, domyslneOpinii, domyslnePrzegladow, domyslneWnioskow, scalUstawienia, sprawdzUstawienia, type UstawieniaFinansowania, type UstawieniaPrzegladow, type UstawieniaWnioskow } from "./ustawienia";
import { aktualnaZgoda, decyzjaPrzypomnienia, dodajMiesiace, interwalPrzegladu, oknoBazyPrzegladu, sprawdzZmianeSerwisu, terminPrzegladu, TOLERANCJA_CRONA_DNI } from "@/lib/przeglady/reguly";
import { braki, checklista, dokumentyScenariusza, kluczZNazwy, przypomniecOBrakach } from "@/lib/wnioski/reguly";
import { mozeWystawic, schematOpiniiKlienta, skladnikRankingu, sredniaPubliczna, wplywNaRanking } from "@/lib/opinie/reguly";
import { atrapaPartnera, brakiFinansowania, modulWidoczny, przykladKompletny, rataZPrzykladu, sprawdzKwote } from "@/lib/finansowanie/reguly";
import * as finansowanie from "@/lib/finansowanie/reguly";
import { etapKlienta, instalatorWidoczny } from "@/lib/strefa/os";
import { lejek, limitWPamieci, schematZdarzenia } from "@/lib/sciezka/lejek";
import { raportZapytan, zestawienie } from "@/lib/raporty/agregacje";
import { maskujTokeny, montazZakonczony, przypomnieniePrzegladu, przypomnienieWniosku } from "@/lib/email/szablony";

const D = (s: string) => new Date(`${s}T12:00:00Z`);

describe("ustawienia modułów fazy D – nic nie jest wymyślone", () => {
  it("wszystkie moduły domyślnie wyłączone, liczby puste, scenariusze dotacji puste", () => {
    expect(domyslnePrzegladow).toEqual({ wlaczony: false, interwalDomyslnyMies: null, dniPrzed: null, ponowienieDni: null, maksPrzypomnien: null });
    expect(domyslneWnioskow.wlaczony).toBe(false);
    expect(domyslneWnioskow.scenariusze).toEqual([]);
    expect(domyslneWnioskow.dniPrzypomnienia).toBeNull();
    expect(domyslneOpinii.wlaczony).toBe(false);
    expect(domyslneOpinii.wplywNaRanking).toBe(false);
    expect(domyslneFinansowania.wlaczony).toBe(false);
    expect([domyslneFinansowania.rrsoProc, domyslneFinansowania.oprocentowanieProc, domyslneFinansowania.prowizjaProc]).toEqual([null, null, null]);
    expect(Object.values(domyslneFinansowania.przyklad).every((v) => v === null)).toBe(true);
  });
  it("brak zapisu albo zapis uszkodzony = wartości domyślne (moduł wyłączony)", () => {
    expect(scalUstawienia("przeglady", undefined)).toEqual(domyslnePrzegladow);
    expect(scalUstawienia("finansowanie", { wlaczony: true, rrsoProc: "dużo" })).toEqual(domyslneFinansowania);
    expect(scalUstawienia("opinie", [1, 2])).toEqual(domyslneOpinii);
    expect(scalUstawienia("przeglady", { wlaczony: true, dniPrzed: 14 })).toMatchObject({ wlaczony: true, dniPrzed: 14, interwalDomyslnyMies: null });
  });
  it("walidacja: dokument listy wymaga źródła, etapy nie mogą być puste", () => {
    const bez = sprawdzUstawienia("wnioski", { ...domyslneWnioskow, scenariusze: [{ klucz: "a", nazwa: "Wariant", dokumenty: [{ klucz: "d", nazwa: "Dokument", opis: "", dla: "klient", zrodlo: "" }] }] });
    expect(bez.ok).toBe(false);
    expect(sprawdzUstawienia("wnioski", { ...domyslneWnioskow, etapy: [] }).ok).toBe(false);
    expect(sprawdzUstawienia("przeglady", { ...domyslnePrzegladow, interwalDomyslnyMies: NaN }).ok).toBe(false);
  });
});

describe("15c przeglądy", () => {
  const u: UstawieniaPrzegladow = { wlaczony: true, interwalDomyslnyMies: null, dniPrzed: 30, ponowienieDni: 7, maksPrzypomnien: 3 };
  it("interwał: DTR ma pierwszeństwo, potem panel, brak obu = brak przypomnień", () => {
    expect(interwalPrzegladu(12, { interwalDomyslnyMies: 24 })).toEqual({ miesiace: 12, zrodlo: "dtr" });
    expect(interwalPrzegladu(null, { interwalDomyslnyMies: 24 })).toEqual({ miesiace: 24, zrodlo: "panel" });
    expect(interwalPrzegladu(null, { interwalDomyslnyMies: null })).toBeNull();
    expect(terminPrzegladu(D("2026-01-15"), null, null)).toBeNull();
  });
  it("termin od montażu albo ostatniego przeglądu; koniec miesiąca przycinany", () => {
    expect(terminPrzegladu(D("2026-01-15"), null, { miesiace: 12, zrodlo: "dtr" })!.toISOString().slice(0, 10)).toBe("2027-01-15");
    expect(terminPrzegladu(D("2026-01-15"), D("2027-02-01"), { miesiace: 12, zrodlo: "dtr" })!.toISOString().slice(0, 10)).toBe("2028-02-01");
    expect(dodajMiesiace(D("2026-01-31"), 1).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
  it("przypomnienie: tylko przy zgodzie, bez wyłączenia, w oknie, z ponowieniami do limitu", () => {
    const s = { termin: D("2027-01-15"), zgoda: true, wylaczone: false, potwierdzone: false, wyslane: [] as Date[] };
    expect(decyzjaPrzypomnienia(s, u, D("2026-12-01"))).toMatchObject({ wyslij: false, powod: "za wcześnie" });
    expect(decyzjaPrzypomnienia(s, u, D("2026-12-20"))).toEqual({ wyslij: true, numer: 1 });
    expect(decyzjaPrzypomnienia({ ...s, zgoda: false }, u, D("2026-12-20")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia({ ...s, wylaczone: true }, u, D("2026-12-20")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia({ ...s, potwierdzone: true }, u, D("2026-12-20")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia({ ...s, wyslane: [D("2026-12-20")] }, u, D("2026-12-24")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia({ ...s, wyslane: [D("2026-12-20")] }, u, D("2026-12-27"))).toEqual({ wyslij: true, numer: 2 });
    expect(decyzjaPrzypomnienia({ ...s, wyslane: [D("2026-12-01"), D("2026-12-08"), D("2026-12-15")] }, u, D("2027-01-01")).wyslij).toBe(false);
  });
  it("puste parametry panelu wyłączają przypomnienia", () => {
    const s = { termin: D("2027-01-15"), zgoda: true, wylaczone: false, potwierdzone: false, wyslane: [] };
    expect(decyzjaPrzypomnienia(s, { ...u, dniPrzed: null }, D("2027-01-10")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia(s, { ...u, wlaczony: false }, D("2027-01-10")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia({ ...s, termin: null }, u, D("2027-01-10")).wyslij).toBe(false);
    expect(decyzjaPrzypomnienia({ ...s, wyslane: [D("2027-01-01")] }, { ...u, ponowienieDni: null, maksPrzypomnien: 5 }, D("2027-01-14")).wyslij).toBe(false);
  });
  it("zgoda: liczy się ostatnia decyzja klienta, brak wpisu = brak zgody", () => {
    const z = [{ rodzaj: "przypomnienia_przeglady", udzielona: true, kiedy: D("2026-01-01") }, { rodzaj: "przypomnienia_przeglady", udzielona: false, kiedy: D("2026-02-01") }];
    expect(aktualnaZgoda(z, "przypomnienia_przeglady")).toBe(false);
    expect(aktualnaZgoda(z.slice(0, 1), "przypomnienia_przeglady")).toBe(true);
    expect(aktualnaZgoda([], "przypomnienia_przeglady")).toBe(false);
  });
});

describe("15d wniosek o dotację", () => {
  const u: UstawieniaWnioskow = {
    ...domyslneWnioskow, wlaczony: true, dniPrzypomnienia: 7,
    scenariusze: [{ klucz: "s1", nazwa: "Scenariusz testowy", dokumenty: [
      { klucz: "a", nazwa: "Dokument A", opis: "", dla: "klient", zrodlo: "test" },
      { klucz: "b", nazwa: "Dokument B", opis: "", dla: "instalator", zrodlo: "test" },
      { klucz: "c", nazwa: "Dokument C", opis: "", dla: "oba", zrodlo: "test" },
    ] }],
  };
  it("bez scenariusza albo przy pustej konfiguracji lista = null (do weryfikacji), nic nie zgadujemy", () => {
    expect(checklista(domyslneWnioskow, null, "klient", [], null)).toBeNull();
    expect(checklista(domyslneWnioskow, "s1", "klient", [], null)).toBeNull();
    expect(dokumentyScenariusza(u, "nie-ma")).toBeNull();
  });
  it("checklisty klienta i instalatora zależą od scenariusza; plik albo odhaczenie = gotowe", () => {
    expect(checklista(u, "s1", "klient", [], null)!.map((p) => p.klucz)).toEqual(["a", "c"]);
    expect(checklista(u, "s1", "instalator", [], null)!.map((p) => p.klucz)).toEqual(["b", "c"]);
    const l = checklista(u, "s1", "wszystko", [{ klucz: "a" }], { b: { kto: "inst@x.pl", kiedy: "2026-12-01" } })!;
    expect(braki(l).map((p) => p.klucz)).toEqual(["c"]);
  });
  it("przypomnienie o brakach tylko w oknie przed terminem i raz na dobę", () => {
    const p = { termin: D("2026-12-20"), brakow: 2, ostatnio: null };
    expect(przypomniecOBrakach(p, u, D("2026-12-01"))).toBe(false);
    expect(przypomniecOBrakach(p, u, D("2026-12-15"))).toBe(true);
    expect(przypomniecOBrakach({ ...p, ostatnio: D("2026-12-15") }, u, new Date(D("2026-12-15").getTime() + 3600_000))).toBe(false);
    expect(przypomniecOBrakach({ ...p, brakow: 0 }, u, D("2026-12-15"))).toBe(false);
    expect(przypomniecOBrakach(p, { ...u, dniPrzypomnienia: null }, D("2026-12-15"))).toBe(false);
  });
  it("termin to cały dzień: upływa z końcem dnia w czasie polskim", () => {
    const p = { termin: D("2026-12-20"), brakow: 1, ostatnio: null };
    expect(przypomniecOBrakach(p, u, new Date("2026-12-20T20:00:00Z"))).toBe(true); // 21:00 w Polsce – jeszcze w terminie
    expect(przypomniecOBrakach(p, u, new Date("2026-12-20T23:30:00Z"))).toBe(false); // 00:30 następnego dnia
  });
  it("klucz z nazwy bez polskich znaków", () => {
    expect(kluczZNazwy("Zaświadczenie o dochodach")).toBe("zaswiadczenie-o-dochodach");
  });
});

describe("15c przeglądy – cron i serwis", () => {
  const u: UstawieniaPrzegladow = { wlaczony: true, interwalDomyslnyMies: 12, dniPrzed: 30, ponowienieDni: 7, maksPrzypomnien: 3 };
  const teraz = D("2026-12-05");
  it("okno dat bazowych: tylko instalacje z terminem w oknie przypomnień", () => {
    const o = oknoBazyPrzegladu([12, 24, null], u, teraz)!;
    // najpóźniejsza baza: termin = teraz + 30 dni przy najkrótszym interwale (12 mies.)
    expect(o.do.toISOString().slice(0, 10)).toBe("2026-01-04");
    // najwcześniejsza baza: ostatnie ponowienie (2 × 7 dni) + tolerancja crona, najdłuższy interwał (24 mies.)
    const terminMin = new Date(teraz.getTime() + (30 - 14 - TOLERANCJA_CRONA_DNI) * 86_400_000);
    expect(o.od.toISOString()).toBe(dodajMiesiace(terminMin, -24).toISOString());
    expect(oknoBazyPrzegladu([null, undefined], u, teraz)).toBeNull();
    expect(oknoBazyPrzegladu([12], { ...u, dniPrzed: null }, teraz)).toBeNull();
  });
  it("okno obejmuje każdą instalację, której przypomnienie jest należne", () => {
    const o = oknoBazyPrzegladu([12], u, teraz)!;
    for (const baza of ["2025-12-10", "2026-01-04", "2025-11-25"]) {
      const termin = terminPrzegladu(D(baza), null, { miesiace: 12, zrodlo: "panel" })!;
      const d = decyzjaPrzypomnienia({ termin, zgoda: true, wylaczone: false, potwierdzone: false, wyslane: [] }, u, teraz);
      expect(d.wyslij).toBe(true);
      expect(D(baza).getTime() >= o.od.getTime() && D(baza).getTime() <= o.do.getTime()).toBe(true);
    }
    expect(D("2026-02-01").getTime() > o.do.getTime()).toBe(true); // termin za daleko – poza oknem
  });
  it("serwis: bez cofania z „wykonane”, bez daty wykonania z przyszłości (czas polski)", () => {
    expect(sprawdzZmianeSerwisu("WYKONANE", "NOWE", "", teraz)).toMatch(/nie może wrócić/);
    expect(sprawdzZmianeSerwisu("WYKONANE", "ANULOWANE", "", teraz)).not.toBeNull();
    expect(sprawdzZmianeSerwisu("WYKONANE", "WYKONANE", "2026-12-01", teraz)).toBeNull();
    expect(sprawdzZmianeSerwisu("UMOWIONE", "WYKONANE", "2026-12-06", teraz)).toMatch(/z przyszłości/);
    expect(sprawdzZmianeSerwisu("UMOWIONE", "WYKONANE", "2026-12-06", new Date("2026-12-05T23:30:00Z"))).toBeNull(); // w Polsce już 6.12
    expect(sprawdzZmianeSerwisu("NOWE", "UMOWIONE", "", teraz)).toBe("Podaj datę wizyty.");
    expect(sprawdzZmianeSerwisu("NOWE", "UMOWIONE", "2027-01-10", teraz)).toBeNull(); // wizyta może być w przyszłości
  });
});

describe("15b opinie – zbudowane, domyślnie bez publikacji i wpływu na ranking", () => {
  const zaMontazem = { status: "MONTAZ_ZAKONCZONY" as const, maInstalacje: true, maOpinie: false, zanonimizowano: false };
  it("tylko klient ze zrealizowanym zleceniem, raz", () => {
    expect(mozeWystawic(zaMontazem, domyslneOpinii).ok).toBe(true);
    expect(mozeWystawic({ ...zaMontazem, status: "OFERTA", maInstalacje: false }, domyslneOpinii).ok).toBe(false);
    expect(mozeWystawic({ ...zaMontazem, maOpinie: true }, domyslneOpinii).ok).toBe(false);
    expect(mozeWystawic(zaMontazem, { ...domyslneOpinii, zbieranie: false }).ok).toBe(false);
  });
  it("wyłączony moduł: brak publikacji i zero wpływu na ranking", () => {
    const op = [{ ocena: 5, status: "ZATWIERDZONA" }, { ocena: 1, status: "OCZEKUJE" }];
    expect(sredniaPubliczna(op, domyslneOpinii)).toBeNull();
    expect(skladnikRankingu(op, domyslneOpinii)).toBe(0);
    expect(wplywNaRanking({ ...domyslneOpinii, wplywNaRanking: true })).toBe(false);
    expect(sredniaPubliczna(op, { ...domyslneOpinii, wlaczony: true })).toEqual({ srednia: 5, liczba: 1 });
    expect(skladnikRankingu(op, { ...domyslneOpinii, wlaczony: true })).toBe(0);
    expect(skladnikRankingu(op, { ...domyslneOpinii, wlaczony: true, wplywNaRanking: true })).toBe(5);
  });
  it("opinie demo nie liczą się do średniej publicznej", () => {
    const op = [{ ocena: 5, status: "ZATWIERDZONA", demo: true }, { ocena: 3, status: "ZATWIERDZONA", demo: false }];
    expect(sredniaPubliczna(op, { ...domyslneOpinii, wlaczony: true })).toEqual({ srednia: 3, liczba: 1 });
    expect(sredniaPubliczna([op[0]], { ...domyslneOpinii, wlaczony: true })).toBeNull();
  });
  it("walidacja gwiazdek i komentarza", () => {
    expect(schematOpiniiKlienta.safeParse({ ocena: "0", komentarz: "" }).success).toBe(false);
    expect(schematOpiniiKlienta.safeParse({ ocena: "6", komentarz: "" }).success).toBe(false);
    expect(schematOpiniiKlienta.safeParse({ ocena: "4", komentarz: "x".repeat(2001) }).success).toBe(false);
    expect(schematOpiniiKlienta.safeParse({ ocena: "4", komentarz: " ok " }).data).toEqual({ ocena: 4, komentarz: "ok" });
  });
});

describe("15e finansowanie – tylko parametry partnera", () => {
  const pelne: UstawieniaFinansowania = {
    wlaczony: true, partner: "Partner testowy", rrsoProc: 1, oprocentowanieProc: 12, prowizjaProc: 0, okresyMies: [12], kwotaMinGrosze: null, kwotaMaxGrosze: null,
    przyklad: { kwotaKredytuGrosze: 1, okresMies: 1, liczbaRat: 1, rataGrosze: 1, oprocentowanieProc: 1, rrsoProc: 1, prowizjaGrosze: 0, calkowityKosztGrosze: 0, calkowitaKwotaDoZaplatyGrosze: 1, dataWyliczenia: "2026-12-01" },
  };
  const prawdziwy = { atrapa: false, demo: false };
  it("puste parametry = moduł ukryty, także przy włączonym przełączniku", () => {
    expect(modulWidoczny(domyslneFinansowania, prawdziwy)).toBe(false);
    expect(modulWidoczny({ ...domyslneFinansowania, wlaczony: true }, prawdziwy)).toBe(false);
    expect(brakiFinansowania({ ...pelne, rrsoProc: null }, prawdziwy)).toEqual(["RRSO"]);
    expect(modulWidoczny({ ...pelne, przyklad: { ...pelne.przyklad, rrsoProc: null } }, prawdziwy)).toBe(false);
    expect(przykladKompletny(pelne.przyklad)).toBe(true);
    expect(modulWidoczny(pelne, prawdziwy)).toBe(true);
  });
  it("atrapa partnera ukrywa moduł poza DEMO_MODE", () => {
    expect(modulWidoczny(pelne, { atrapa: true, demo: false })).toBe(false);
    expect(brakiFinansowania(pelne, { atrapa: true, demo: false })).toEqual(["partner finansowy niewybrany (atrapa)"]);
    expect(modulWidoczny(pelne, { atrapa: true, demo: true })).toBe(true);
    // Domyślny kontekst: adapter to atrapa, testy nie mają DEMO_MODE.
    expect(modulWidoczny(pelne)).toBe(false);
  });
  it("Piecomat nie liczy raty: tylko rata z przykładu partnera, bez niej „do weryfikacji u partnera”", () => {
    expect("rataOrientacyjna" in finansowanie).toBe(false);
    expect(rataZPrzykladu({ rataGrosze: null })).toBe("do weryfikacji u partnera");
    expect(rataZPrzykladu({ rataGrosze: 88_849 })).toMatch(/888,49/);
  });
  it("kwota i okres w granicach partnera", () => {
    expect(sprawdzKwote(100, 24, pelne)).toBe("Wybierz okres z listy.");
    expect(sprawdzKwote(100, 12, { ...pelne, kwotaMinGrosze: 1000 })).toBe("Kwota poniżej minimum partnera.");
    expect(sprawdzKwote(100, 12, pelne)).toBeNull();
  });
  it("atrapa partnera niczego nie wysyła", async () => {
    const w = await atrapaPartnera.przekaz({ numerZapytania: "PCM-1", imie: "A", telefon: "500000000", email: null, kwotaGrosze: 1, okresMies: 1 });
    expect(w.odpowiedz).toContain("atrapa");
    expect(w.ok).toBe(false);
    expect(w.idPartnera).toBeNull();
  });
});

describe("strefa klienta – oś statusu", () => {
  it("klient nie widzi przekazań między instalatorami", () => {
    for (const s of ["NOWE", "DO_RECZNEGO_PRZYDZIALU", "PRZYDZIELONE", "ODRZUCONE", "WYGASLE"] as const) {
      expect(etapKlienta(s).indeks).toBe(0);
      expect(instalatorWidoczny(s)).toBe(false);
    }
    expect(etapKlienta("MONTAZ_ZAKONCZONY").indeks).toBe(5);
    expect(instalatorWidoczny("PRZYJETE")).toBe(true);
  });
});

describe("15h raporty i ścieżka", () => {
  it("zdarzenie z przeglądarki: tylko start doboru i wynik, bez dodatkowych pól", () => {
    expect(schematZdarzenia.safeParse({ etap: "START_DOBORU" }).success).toBe(true);
    expect(schematZdarzenia.safeParse({ etap: "ZAPYTANIE" }).success).toBe(false);
    expect(schematZdarzenia.safeParse({ etap: "WYNIK", telefon: "500000000" }).success).toBe(false);
    expect(schematZdarzenia.safeParse({ etap: "WYNIK", kategoria: "<script>" }).success).toBe(false);
  });
  it("limit w pamięci na IP dla /api/sciezka", () => {
    const lim = limitWPamieci({ limit: 2, oknoMs: 60_000, maksKluczy: 2 });
    expect([lim("1.1.1.1", 0), lim("1.1.1.1", 1), lim("1.1.1.1", 2)]).toEqual([true, true, false]);
    expect(lim("2.2.2.2", 3)).toBe(true); // osobny licznik
    expect(lim("1.1.1.1", 60_000)).toBe(true); // nowe okno
    expect(lim("3.3.3.3", 60_001)).toBe(true); // przepełnienie mapy czyści wygasłe wpisy
  });
  it("lejek z procentem przejścia", () => {
    const l = lejek({ START_DOBORU: 200, WYNIK: 100, ZAPYTANIE: 10 });
    expect(l.map((e) => e.liczba)).toEqual([200, 100, 10, 0, 0]);
    expect(l[1].procentPoprzedniego).toBe(50);
    expect(l[4].procentPoprzedniego).toBeNull();
  });
  it("zestawienia per powiat i lejek do CSV", () => {
    const r = raportZapytan([
      { wojewodztwo: "małopolskie", powiat: "krakowski", kategoria: "pompa", zrodlo: null, status: "MONTAZ_ZAKONCZONY" },
      { wojewodztwo: "małopolskie", powiat: "krakowski", kategoria: "pompa", zrodlo: null, status: "NOWE" },
    ]);
    expect(r.powiaty).toEqual([{ nazwa: "krakowski (małopolskie)", liczba: 2 }]);
    expect(r.lejek[2].liczba).toBe(1);
    expect(zestawienie("powiaty", r, []).wiersze).toEqual([["krakowski (małopolskie)", 2, 100]]);
    expect(zestawienie("lejek", r, lejek({ START_DOBORU: 4, WYNIK: 2 })).wiersze[1]).toEqual(["Wynik doboru", 2, 50]);
  });
});

describe("e-maile fazy D", () => {
  it("token strefy klienta maskowany w skrzynce nadawczej", () => {
    const t = przypomnieniePrzegladu({ imie: "Jan", urzadzenie: "X", termin: "1.01.2027", link: "https://p.pl/strefa-klienta/abc.def-ghi", numer: 1 });
    expect(maskujTokeny(t.tekst)).not.toContain("abc.def-ghi");
    expect(maskujTokeny(t.tekst)).toContain("/strefa-klienta/[ukryto]");
  });
  it("prośba o opinię tylko gdy zbieranie włączone; wniosek z dopiskiem o funduszu", () => {
    expect(montazZakonczony({ numer: "N", imie: "J", urzadzenie: "U", link: "L", prosbaOOpinie: false }).tekst).not.toContain("ocenisz");
    expect(montazZakonczony({ numer: "N", imie: "J", urzadzenie: "U", link: "L", prosbaOOpinie: true }).tekst).toContain("ocenisz");
    expect(przypomnienieWniosku({ numerZapytania: "N", termin: "T", braki: ["A"], link: "L" }).tekst).toContain("decyzję podejmuje fundusz");
  });
});
