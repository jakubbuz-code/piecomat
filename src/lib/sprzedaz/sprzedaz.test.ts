import { describe, expect, it } from "vitest";
import {
  bladPlatnosci, dataDostawy, mozeOdstapic, opcjePlatnosci, pozycjeSprzedazy, schematDostawy, sprawdzZmianeStatusu, statusPoWplacie, sumaBruttoGrosze,
  terminOdstapienia, zlNaGrosze, type CenaPozycji,
} from "./reguly";
import { kwotaRaportu, raportMarzy } from "./marza";
import { atrapaOperatoraKlienta, operatorPlatnosciKlienta, podpisanePowiadomienie, sekretWebhooka } from "./operator";
import { scalSprzedaz, SZKIC_REGULAMINU } from "./ustawienia";
import { poprawBom } from "@/lib/zapytania/konfiguracja";
import { decyzjaKonfiguracji } from "@/lib/zapytania/przejscia";
import { adapterEmail, trescZamowieniaEmail } from "@/lib/hurtownie/zamowienia";
import { zCena, zbudujZestaw } from "@/lib/zestawy";
import { produkt } from "@/lib/demo/katalog";

describe("twarda blokada płatności (sekcja 11)", () => {
  it("niezweryfikowanej konfiguracji nie da się opłacić", () => {
    for (const k of ["NIEZWERYFIKOWANA", "OGLEDZINY"]) {
      expect(bladPlatnosci({ konfiguracjaStatus: k, operatorDostepny: true, kwotaBruttoGrosze: 10000 })).toMatch(/zatwierdzeniu konfiguracji/);
    }
    expect(bladPlatnosci({ konfiguracjaStatus: "ZATWIERDZONA", operatorDostepny: true, kwotaBruttoGrosze: 10000 })).toBeNull();
    expect(bladPlatnosci({ konfiguracjaStatus: "POPRAWIONA", operatorDostepny: true, kwotaBruttoGrosze: 10000 })).toBeNull();
  });
  it("bez operatora (poza trybem testowym) i bez ceny – brak płatności", () => {
    expect(bladPlatnosci({ konfiguracjaStatus: "ZATWIERDZONA", operatorDostepny: false, kwotaBruttoGrosze: 1 })).toMatch(/do ustalenia/);
    expect(bladPlatnosci({ konfiguracjaStatus: "ZATWIERDZONA", operatorDostepny: true, kwotaBruttoGrosze: null })).toMatch(/wycena po kontakcie/);
  });
  it("operator płatności tylko w DEMO_MODE albo PLATNOSCI_TRYB=test", () => {
    expect(operatorPlatnosciKlienta({})).toBeNull();
    expect(operatorPlatnosciKlienta({ PLATNOSCI_TRYB: "produkcja" })).toBeNull();
    expect(operatorPlatnosciKlienta({ PLATNOSCI_TRYB: "test" })?.testowy).toBe(true);
    expect(operatorPlatnosciKlienta({ DEMO_MODE: "true" })?.nazwa).toBe("atrapa");
  });
});

describe("opcje płatności: zaliczka / całość / dopłata", () => {
  const baza = { status: "OCZEKUJE_NA_PLATNOSC" as const, kwotaBruttoGrosze: 1_000_000, saldoGrosze: 0 };
  it("zaliczka tylko, gdy ustawiona w panelu i mniejsza od całości (null = niedostępna)", () => {
    expect(opcjePlatnosci({ ...baza, zaliczkaGrosze: null }).map((o) => o.rodzaj)).toEqual(["CALOSC"]);
    expect(opcjePlatnosci({ ...baza, zaliczkaGrosze: 200_000 })).toEqual([
      { rodzaj: "ZALICZKA", kwotaGrosze: 200_000, opis: "Zaliczka" }, { rodzaj: "CALOSC", kwotaGrosze: 1_000_000, opis: "Całość" },
    ]);
    expect(opcjePlatnosci({ ...baza, zaliczkaGrosze: 1_000_000 }).map((o) => o.rodzaj)).toEqual(["CALOSC"]);
  });
  it("po zaliczce – dopłata reszty; po opłaceniu – nic", () => {
    expect(opcjePlatnosci({ ...baza, status: "ZALICZKA_OPLACONA", saldoGrosze: 200_000, zaliczkaGrosze: 200_000 })).toEqual([{ rodzaj: "DOPLATA", kwotaGrosze: 800_000, opis: "Dopłata pozostałej kwoty" }]);
    expect(opcjePlatnosci({ ...baza, status: "OPLACONE", saldoGrosze: 1_000_000, zaliczkaGrosze: null })).toEqual([]);
  });
  it("status po wpłacie wynika z salda", () => {
    expect(statusPoWplacie("OCZEKUJE_NA_PLATNOSC", 200, 1000)).toBe("ZALICZKA_OPLACONA");
    expect(statusPoWplacie("ZALICZKA_OPLACONA", 1000, 1000)).toBe("OPLACONE");
    expect(statusPoWplacie("ZAMOWIONE", 1000, 1000)).toBe("ZAMOWIONE");
  });
  it("ustawienia: zaliczka bez wartości domyślnej", () => {
    expect(scalSprzedaz(null).zaliczkaGrosze).toBeNull();
    expect(scalSprzedaz({ zaliczkaGrosze: -5 }).zaliczkaGrosze).toBeNull();
    expect(scalSprzedaz({ zaliczkaGrosze: 50_000 }).zaliczkaGrosze).toBe(50_000);
  });
});

describe("statusy zamówienia klienta", () => {
  it("anulowanie i zwrot wymagają zwrotu wpłat", () => {
    expect(sprawdzZmianeStatusu("OPLACONE", "ANULOWANE", 1000).ok).toBe(false);
    expect(sprawdzZmianeStatusu("OPLACONE", "ANULOWANE", 0).ok).toBe(true);
    expect(sprawdzZmianeStatusu("ODSTAPIENIE", "ZWROT", 1).ok).toBe(false);
    expect(sprawdzZmianeStatusu("ODSTAPIENIE", "ZWROT", 0).ok).toBe(true);
  });
  it("statusów płatności nie ustawia się ręcznie", () => {
    expect(sprawdzZmianeStatusu("OCZEKUJE_NA_PLATNOSC", "OPLACONE", 0).ok).toBe(false);
    expect(sprawdzZmianeStatusu("OPLACONE", "ZAMOWIONE", 0).ok).toBe(false);
    expect(sprawdzZmianeStatusu("ZAMOWIONE", "WYSLANE", 0).ok).toBe(true);
    expect(sprawdzZmianeStatusu("DOSTARCZONE", "REKLAMACJA", 0).ok).toBe(true);
  });
});

describe("odstąpienie 14 dni (Europe/Warsaw)", () => {
  it("dnia dostawy nie liczymy; koniec 14. dnia czasu polskiego (zima, UTC+1)", () => {
    // Dostawa 2026-12-10 23:30 czasu polskiego (22:30 UTC) – w UTC to jeszcze 10 grudnia.
    const t = terminOdstapienia(new Date("2026-12-10T22:30:00Z"))!;
    expect(t.toISOString()).toBe("2026-12-24T22:59:59.999Z");
  });
  it("dostawa po północy czasu polskiego liczy się od kolejnego dnia (granica dnia w PL, nie w UTC)", () => {
    // 2026-12-10 23:30 UTC = 2026-12-11 00:30 w Polsce.
    expect(terminOdstapienia(new Date("2026-12-10T23:30:00Z"))!.toISOString()).toBe("2026-12-25T22:59:59.999Z");
  });
  it("zmiana czasu w trakcie terminu (marzec, UTC+1 → UTC+2)", () => {
    expect(terminOdstapienia(new Date("2027-03-20T10:00:00Z"))!.toISOString()).toBe("2027-04-03T21:59:59.999Z");
  });
  it("niedostarczone – brak terminu, odstąpienie możliwe; po terminie – nie; tylko konsument", () => {
    expect(terminOdstapienia(null)).toBeNull();
    const dostarczono = new Date("2026-12-01T10:00:00Z");
    expect(mozeOdstapic({ konsument: true, status: "WYSLANE", dostarczono: null }).ok).toBe(true);
    expect(mozeOdstapic({ konsument: true, status: "DOSTARCZONE", dostarczono }, new Date("2026-12-15T22:59:00Z")).ok).toBe(true);
    expect(mozeOdstapic({ konsument: true, status: "DOSTARCZONE", dostarczono }, new Date("2026-12-15T23:00:00Z")).ok).toBe(false);
    expect(mozeOdstapic({ konsument: false, status: "DOSTARCZONE", dostarczono }, dostarczono).ok).toBe(false);
    expect(mozeOdstapic({ konsument: true, status: "OCZEKUJE_NA_PLATNOSC", dostarczono: null }).ok).toBe(false);
  });
  it("szkic regulaminu: bez wymyślonych kwot i z miejscami do uzupełnienia przez prawnika", () => {
    expect(SZKIC_REGULAMINU).toMatch(/DO UZUPEŁNIENIA PRZEZ PRAWNIKA/);
    expect(SZKIC_REGULAMINU).toMatch(/14 dni/);
    expect(SZKIC_REGULAMINU).not.toMatch(/\d+[,.]?\d*\s*zł/);
  });
});

describe("dane dostawy", () => {
  it("walidacja i normalizacja telefonu", () => {
    const ok = schematDostawy.safeParse({ odbiorca: "Jan Test", ulica: "Testowa 1", kodPocztowy: "00-001", miejscowosc: "Testowo", telefon: "+48 500 000 000", konsument: "tak", regulamin: "tak" });
    expect(ok.success && ok.data.telefon).toBe("500000000");
    expect(ok.success && ok.data.konsument).toBe(true);
    expect(schematDostawy.safeParse({ odbiorca: "Jan Test", ulica: "Testowa 1", kodPocztowy: "00001", miejscowosc: "T", telefon: "1", konsument: "tak" }).success).toBe(false);
  });
  it("bez akceptacji regulaminu – błąd", () => {
    const r = schematDostawy.safeParse({ odbiorca: "Jan Test", ulica: "Testowa 1", kodPocztowy: "00-001", miejscowosc: "Testowo", telefon: "500000000", konsument: "tak" });
    expect(r.success).toBe(false);
  });
});

describe("pozycje i kwoty (Decimal, ROUND_HALF_UP)", () => {
  const cena = (brutto: number | null, demo = false): CenaPozycji => ({ brutto, netto: null, zakupNetto: null, vatProc: null, zrodlo: "test", demo });
  it("montaż poza sprzedażą, brak ceny = do weryfikacji", () => {
    const r = pozycjeSprzedazy([
      { nazwa: "Kocioł", ilosc: 1, jednostka: "szt.", rodzaj: "urzadzenie", slug: "k" },
      { nazwa: "Montaż", ilosc: 1, jednostka: "kpl.", rodzaj: "montaz", cena: 1000 },
      { nazwa: "Zawór", ilosc: 2, jednostka: "szt.", rodzaj: "osprzet", slug: "z" },
    ], new Map([["k", { produktId: "p1", cena: cena(10000.5) }], ["z", { produktId: "p2", cena: cena(null) }]]), false);
    expect(r.pozycje.map((p) => p.nazwa)).toEqual(["Kocioł", "Zawór"]);
    expect(r.braki).toEqual(["Zawór"]);
    expect(sumaBruttoGrosze(r.pozycje)).toBeNull();
  });
  it("cena z katalogu pokazowego tylko w trybie demo", () => {
    const bom = [{ nazwa: "Zasobnik (demo)", ilosc: 1, jednostka: "szt.", rodzaj: "osprzet", slug: "x", cena: 2890, demo: true }];
    expect(pozycjeSprzedazy(bom, new Map(), false).braki).toEqual(["Zasobnik (demo)"]);
    const demo = pozycjeSprzedazy(bom, new Map(), true);
    expect(demo.braki).toEqual([]);
    expect(demo.pozycje[0].demo).toBe(true);
  });
  it("suma zaokrąglana raz do grosza", () => {
    expect(sumaBruttoGrosze([{ ilosc: 3, cenaBrutto: 0.335 }])).toBe(101); // 1,005 → 1,01
    expect(sumaBruttoGrosze([{ ilosc: 1, cenaBrutto: 0.1 }, { ilosc: 1, cenaBrutto: 0.2 }])).toBe(30);
    expect(zlNaGrosze("19490.00")).toBe(1_949_000);
  });
});

describe("raport marży per zamówienie", () => {
  it("marża netto i procent z Decimal", () => {
    const r = raportMarzy([{ ilosc: 1, cenaBrutto: "1230.00", cenaNetto: "1000.00", vatProc: 23, cenaZakupuNetto: "800.00" }, { ilosc: 3, cenaBrutto: "12.30", cenaNetto: null, vatProc: 23, cenaZakupuNetto: "7.333" }]);
    expect(r.sprzedazBrutto).toBe("1266.90");
    expect(r.sprzedazNetto).toBe("1030.00");
    expect(r.zakupNetto).toBe("822.00"); // 800 + 21,999 → 822,00 (zaokrąglenie raz)
    expect(r.marzaNetto).toBe("208.00");
    expect(r.marzaProc).toBe("20.19");
    expect(r.zrodloZakupu).toBe("cennik");
  });
  it("brak ceny zakupu albo VAT = do weryfikacji (null), nie zero", () => {
    const r = raportMarzy([{ ilosc: 1, cenaBrutto: "100", cenaNetto: null, vatProc: null, cenaZakupuNetto: null }]);
    expect(r.sprzedazNetto).toBeNull();
    expect(r.zakupNetto).toBeNull();
    expect(r.marzaNetto).toBeNull();
    expect(r.braki.length).toBe(2);
    expect(kwotaRaportu(r.marzaNetto)).toBe("do weryfikacji");
  });
  it("koszt z zamówienia w hurtowni ma pierwszeństwo", () => {
    const r = raportMarzy([{ ilosc: 1, cenaBrutto: "1230", cenaNetto: "1000", vatProc: 23, cenaZakupuNetto: null }], 750.5);
    expect(r.zakupNetto).toBe("750.50");
    expect(r.marzaNetto).toBe("249.50");
    expect(r.zrodloZakupu).toBe("zamowienie_hurtowni");
  });
});

describe("powiadomienie operatora (webhook) – podpis", () => {
  const sekret = "sekret-testowy-co-najmniej-32-znaki!!";
  const zd = { id: "e1", typ: "platnosc.oplacona" as const, platnoscId: "p1", kwotaGrosze: 100, zewnetrzneId: null };
  it("poprawny podpis → zdarzenie", () => {
    const { body, podpis } = podpisanePowiadomienie(sekret, zd);
    const r = atrapaOperatoraKlienta.odczytajPowiadomienie(body, podpis, sekret);
    expect(r.ok && r.zdarzenie.platnoscId).toBe("p1");
  });
  it("zły sekret, zmieniona treść, stary znacznik czasu – odrzucone", () => {
    const { body, podpis } = podpisanePowiadomienie(sekret, zd);
    expect(atrapaOperatoraKlienta.odczytajPowiadomienie(body, podpis, "inny-sekret").ok).toBe(false);
    expect(atrapaOperatoraKlienta.odczytajPowiadomienie(body.replace("100", "1"), podpis, sekret).ok).toBe(false);
    const stary = podpisanePowiadomienie(sekret, zd, Math.floor(Date.now() / 1000) - 3600);
    expect(atrapaOperatoraKlienta.odczytajPowiadomienie(stary.body, stary.podpis, sekret).ok).toBe(false);
    expect(atrapaOperatoraKlienta.odczytajPowiadomienie(body, null, sekret).ok).toBe(false);
  });
  it("brak sekretu = webhook wyłączony", () => {
    expect(sekretWebhooka({})).toBeNull();
    expect(sekretWebhooka({ PLATNOSCI_WEBHOOK_SEKRET: " x " })).toBe("x");
  });
});

describe("poprawka konfiguracji przez instalatora (BOM)", () => {
  const bom = [
    { nazwa: "Kocioł", ilosc: 1, jednostka: "szt.", rodzaj: "urzadzenie", slug: "k", cena: 100 },
    { nazwa: "Zawór", ilosc: 1, jednostka: "kpl.", rodzaj: "osprzet", slug: "z" },
    { nazwa: "Montaż", ilosc: 1, jednostka: "kpl.", rodzaj: "montaz" },
  ];
  it("zmiana ilości, usunięcie, dodanie – z opisem do historii", () => {
    const r = poprawBom(bom, { ilosci: [null, 0, 2], dodaj: [{ slug: "b", nazwa: "Bufor", ilosc: 1, jednostka: "szt.", rodzaj: "osprzet" }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bom.map((p) => [p.nazwa, p.ilosc])).toEqual([["Kocioł", 1], ["Montaż", 2], ["Bufor", 1]]);
    expect(r.bom[2].cena).toBeNull(); // cenę policzy cennik, nie instalator
    expect(r.opis).toEqual(["usunięto: Zawór", "Montaż: 1 → 2 kpl.", "dodano: Bufor × 1 szt."]);
  });
  it("bez towaru albo z duplikatem – błąd", () => {
    expect(poprawBom(bom, { ilosci: [0, 0, null], dodaj: [] }).ok).toBe(false);
    expect(poprawBom(bom, { ilosci: [], dodaj: [{ slug: "k", nazwa: "Kocioł", ilosc: 1, jednostka: "szt.", rodzaj: "urzadzenie" }] }).ok).toBe(false);
  });
  it("poprawka ze zmianą BOM nie wymaga długiego opisu; bez zmian – wymaga", () => {
    expect(decyzjaKonfiguracji("PRZYJETE", "POPRAWIONA", "", true).ok).toBe(true);
    expect(decyzjaKonfiguracji("PRZYJETE", "POPRAWIONA", "", false).ok).toBe(false);
  });
});

describe("zamówienie do hurtowni – adapter e-mail", () => {
  const z = { numer: "ZH-2026-00001", csv: "﻿a;b\n1;2", hurtownia: "H", adresEmail: "zamowienia@hurtownia.invalid", adresDostawy: { odbiorca: "Jan", ulica: "Testowa 1", kodPocztowy: "00-001", miejscowosc: "Testowo", telefon: "500000000" } };
  it("treść zawiera adres dostawy klienta i CSV", async () => {
    const t = trescZamowieniaEmail(z);
    expect(t.tekst).toMatch(/Dostawa bezpośrednio do klienta/);
    expect(t.tekst).toMatch(/00-001 Testowo/);
    const wyslane: string[] = [];
    const zapytania: (string | null)[] = [];
    const a = adapterEmail(async (w) => { wyslane.push(w.do); zapytania.push(w.zapytanieId); return { ok: true, odpowiedz: "atrapa" }; });
    expect((await a.wyslij({ ...z, zapytanieId: "zap-1" })).ok).toBe(true);
    expect(wyslane).toEqual(["zamowienia@hurtownia.invalid"]);
    // E-mail z adresem dostawy powiązany z zapytaniem – obejmuje go anonimizacja i eksport RODO.
    expect(zapytania).toEqual(["zap-1"]);
  });
  it("hurtownia bez adresu e-mail – błąd, nic nie wysłano", async () => {
    let wywolano = false;
    const a = adapterEmail(async () => { wywolano = true; return { ok: true, odpowiedz: "" }; });
    expect((await a.wyslij({ ...z, adresEmail: null })).ok).toBe(false);
    expect(wywolano).toBe(false);
  });
});

describe("ceny publiczne z bazy w zestawach i na karcie produktu", () => {
  const p = produkt("demotherm-pellet-16")!;
  it("cena z bazy nadpisuje katalog; null z bazy = wycena po kontakcie", () => {
    expect(zCena(p, new Map([[p.slug, { brutto: 21000, demo: false }]])).cenaBrutto).toBe(21000);
    expect(zCena(p, new Map([[p.slug, { brutto: null, demo: false }]])).cenaBrutto).toBeNull();
    expect(zCena(p, new Map()).cenaBrutto).toBe(p.cenaBrutto);
  });
  it("produkt bez ceny w bazie nie trafia do automatycznego zestawu", () => {
    const args = { kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia" as const, woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" as const, stawki: [], schematy: [] };
    expect(zbudujZestaw(args)?.produkt.slug).toBe(p.slug);
    const bezCeny = zbudujZestaw({ ...args, ceny: new Map([[p.slug, { brutto: null, demo: false }]]) });
    expect(bezCeny?.produkt.slug ?? null).not.toBe(p.slug);
    const zBazy = zbudujZestaw({ ...args, ceny: new Map([[p.slug, { brutto: 20000, demo: false }]]) })!;
    expect(zBazy.bom[0].cena).toBe(20000);
  });
});

describe("data dostawy przy statusie „dostarczone” (Europe/Warsaw)", () => {
  // 2026-12-06 23:30 UTC = 2026-12-07 00:30 w Polsce.
  const teraz = new Date("2026-12-06T23:30:00Z");
  it("puste pole = dziś według kalendarza w Polsce", () => {
    const d = dataDostawy("", teraz);
    expect(d.ok && d.data.toISOString()).toBe("2026-12-06T23:00:00.000Z");
  });
  it("data z przeszłości – północ tego dnia w Polsce; z przyszłości i zła – błąd", () => {
    const d = dataDostawy("2026-07-01", teraz);
    expect(d.ok && d.data.toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(dataDostawy("2026-12-08", teraz)).toMatchObject({ ok: false, blad: expect.stringMatching(/późniejsza niż dziś/) });
    expect(dataDostawy("2026-02-31", teraz).ok).toBe(false);
    expect(dataDostawy("7.12.2026", teraz).ok).toBe(false);
  });
});
