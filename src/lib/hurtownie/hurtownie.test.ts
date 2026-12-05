import { describe, expect, it } from "vitest";
import { NIEJEDNOZNACZNA_LICZBA, dekoduj, niejednoznacznaLiczba, normalizujEan, normalizujKod, parsujCsv, parsujLiczbe, poprawnyEan, wariantyEan, wykryjSeparator } from "./csv";
import { schematProfilu, zastosujProfil } from "./mapowanie";
import { budujRaport, dopasujWiersz, skrotRaportu, zbudujIndeks } from "./dopasowanie";
import { aktualneZakupy, cenaSprzedazy, doGrosza, vatZKonfiguracji, wybierzMarze, type WierszCeny, type WierszMarzy } from "./ceny";
import { csvZamowienia, pozycjeZBom, sprawdzPrzejscie, sumaNetto } from "./zamowienia";
import { WYCENA_PO_KONTAKCIE, kwota } from "@/lib/format";
import { dzienWarszawa, polnocWarszawy } from "@/lib/strefaCzasowa";

// Kwoty, marże i stawki VAT w testach to wartości umowne (fikstury), nie dane rynkowe ani decyzje właściciela.
const enc = (s: string) => new TextEncoder().encode(s);
// Poprawne EAN-13 (cyfra kontrolna policzona): 5901234123457, 4006381333931, 0000000000017 (umowne).
const EAN1 = "5901234123457", EAN2 = "4006381333931", EAN3 = "0000000000017";

describe("dekodowanie pliku", () => {
  it("usuwa BOM UTF-8", () => {
    const r = dekoduj(new Uint8Array([0xef, 0xbb, 0xbf, ...enc("kod;cena")]));
    expect(r).toEqual({ tekst: "kod;cena", kodowanie: "utf-8", bom: true });
  });
  it("rozpoznaje CP1250 (polskie znaki z Excela) i zamienia na UTF-8", () => {
    // „Zawór łączący” w Windows-1250: ó=0xF3, ł=0xB3, ą=0xB9, ę=0xEA (tu: ą,c,z,ą,c,y)
    const bajty = new Uint8Array([0x5a, 0x61, 0x77, 0xf3, 0x72, 0x20, 0xb3, 0xb9, 0x63, 0x7a, 0xb9, 0x63, 0x79]);
    const r = dekoduj(bajty);
    expect(r.kodowanie).toBe("windows-1250");
    expect(r.tekst).toBe("Zawór łączący");
  });
  it("poprawny UTF-8 bez BOM zostaje UTF-8", () => {
    expect(dekoduj(enc("Zawór łączący"))).toMatchObject({ tekst: "Zawór łączący", kodowanie: "utf-8", bom: false });
  });
  it("wymuszone kodowanie z profilu", () => {
    expect(dekoduj(new Uint8Array([0x9c]), "windows-1250").tekst).toBe("ś");
  });
  it("BOM UTF-16 LE i BE (Excel „Tekst Unicode”) – ma pierwszeństwo przed profilem", () => {
    const le = new Uint8Array([0xff, 0xfe, ...[..."Zawór;1"].flatMap((c) => [c.charCodeAt(0) & 0xff, c.charCodeAt(0) >> 8])]);
    const be = new Uint8Array([0xfe, 0xff, ...[..."Zawór;1"].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 0xff])]);
    expect(dekoduj(le)).toEqual({ tekst: "Zawór;1", kodowanie: "utf-16le", bom: true });
    expect(dekoduj(be, "windows-1250")).toEqual({ tekst: "Zawór;1", kodowanie: "utf-16be", bom: true });
  });
});

describe("parser CSV (RFC 4180)", () => {
  it("wykrywa separator ; , i tabulator", () => {
    expect(wykryjSeparator("a;b;c\n1;2,5;3\n")).toBe(";");
    expect(wykryjSeparator("a,b,c\n1,2,3\n")).toBe(",");
    expect(wykryjSeparator("a\tb\n1\t2\n")).toBe("\t");
    expect(wykryjSeparator('a,"b;c",d\n1,"2;3",4\n')).toBe(",");
  });
  it("cudzysłowy: separator, podwójny cudzysłów i nowa linia w polu; numery linii", () => {
    const t = 'kod;nazwa;cena\r\nA1;"Pompa ""X""; 12 kW";100\r\nA2;"Opis\nw dwóch liniach";5,5\r\n\r\nA3;Zwykła;7';
    const r = parsujCsv(t, ";");
    expect(r.bledy).toEqual([]);
    expect(r.rekordy).toEqual([
      { l: 1, k: ["kod", "nazwa", "cena"] },
      { l: 2, k: ["A1", 'Pompa "X"; 12 kW', "100"] },
      { l: 3, k: ["A2", "Opis\nw dwóch liniach", "5,5"] },
      { l: 6, k: ["A3", "Zwykła", "7"] },
    ]);
  });
  it("puste pola i przecinek jako separator", () => {
    expect(parsujCsv('a,,"",d\n', ",").rekordy[0].k).toEqual(["a", "", "", "d"]);
  });
  it("niezamknięty cudzysłów = błąd z numerem linii", () => {
    const r = parsujCsv('kod;cena\nA;"10\nB;20\n', ";");
    expect(r.rekordy).toHaveLength(1);
    expect(r.bledy[0]).toMatchObject({ l: 2 });
  });
});

describe("liczby w polskim formacie", () => {
  it.each([
    ["1 234,56", 1234.56], ["1.234,56", 1234.56], ["1234.56", 1234.56], ["1 234,5 zł", 1234.5], ["99,9 PLN", 99.9],
    ["1,234.56", 1234.56], ["1.234.567", 1234567], ["12", 12], ["0,0451", 0.0451], ["0,045", 0.045], ["1234,567", 1234.567],
  ])("%s → %d", (s, n) => expect(parsujLiczbe(s)).toBe(n));
  it.each(["", "abc", "12,3,4,5x", "1e5", "--1"])("%s → null", (s) => expect(parsujLiczbe(s)).toBeNull());
  it("„auto”: jeden separator i dokładnie 3 cyfry po nim = niejednoznaczne (nie zgadujemy)", () => {
    for (const s of ["1.234", "1,234", "12,500", "-999.000", "1,567 zł"]) {
      expect(niejednoznacznaLiczba(s)).toBe(true);
      expect(parsujLiczbe(s)).toBeNull();
    }
    expect(niejednoznacznaLiczba("1.234,5")).toBe(false);
    expect(niejednoznacznaLiczba("1,23")).toBe(false);
  });
  it("wymuszony znak dziesiętny z profilu rozstrzyga zapis „1.234”", () => {
    expect(parsujLiczbe("1.234", ",")).toBe(1234);
    expect(parsujLiczbe("1.234", ".")).toBe(1.234);
    expect(niejednoznacznaLiczba("1.234", ",")).toBe(false);
  });
});

describe("EAN i kody", () => {
  it("cyfra kontrolna", () => {
    expect(poprawnyEan(EAN1)).toBe(true);
    expect(poprawnyEan("5901234123458")).toBe(false);
    expect(poprawnyEan("96385074")).toBe(true);
    expect(poprawnyEan("123")).toBe(false);
  });
  it("normalizacja kodu producenta", () => expect(normalizujKod(" ab-12/3.x ")).toBe("AB123X"));
  it("GTIN-14: zera z lewej, zła długość bez dopełnienia; warianty zapisu", () => {
    expect(normalizujEan(" 5901234123457 ")).toBe("05901234123457");
    expect(normalizujEan("96385074")).toBe("00000096385074");
    expect(poprawnyEan(normalizujEan(EAN1))).toBe(true);
    expect(normalizujEan("123456789")).toBe("123456789");
    expect(wariantyEan("05901234123457")).toEqual(["5901234123457", "05901234123457"]);
    expect(wariantyEan("00000096385074")).toEqual(["96385074", "000096385074", "0000096385074", "00000096385074"]);
  });
});

const profil = (k: Record<string, string>, o: Partial<{ naglowek: boolean; pominWierszy: number }> = {}) =>
  ({ naglowek: true, pominWierszy: 0, dziesietny: "auto" as const, kolumny: k, ...o });

describe("mapowanie kolumn", () => {
  const rek = parsujCsv(`EAN;Kod;Nazwa;Cena netto;Stan\n${EAN1};K-1;Pompa;1 000,00;dostępny\n;K-2;Zawór;;\n;;Bez kodu;5\n5901234123458;;Zły EAN;5\n${EAN1};;Duplikat;6\n;K-3;Ujemna;-3\n`, ";").rekordy;
  it("błędy z numerem linii i powodem", () => {
    const m = zastosujProfil(rek, profil({ ean: "ean", kodProducenta: "Kod", nazwa: "Nazwa", cenaZakupuNetto: "cena netto", dostepnosc: "#5" }));
    expect(m.brakKolumn).toEqual([]);
    expect(m.wiersze).toEqual([{ l: 2, ean: `0${EAN1}`, kodProducenta: "K-1", nazwa: "Pompa", cenaZakupuNetto: 1000, dostepnosc: "dostępny", jednostka: null, klucz: `0${EAN1}` }]);
    expect(m.bledy.map((b) => [b.l, b.powod.split(" ")[0]])).toEqual([[3, "Brak"], [4, "Brak"], [5, "Niepoprawny"], [6, "Powtórzony"], [7, "Cena"]]);
  });
  it("brak kolumny z profilu w pliku = błąd całego pliku", () => {
    expect(zastosujProfil(rek, profil({ cenaZakupuNetto: "Cena brutto", kodProducenta: "Kod" })).brakKolumn).toEqual(["Cena zakupu netto: „Cena brutto”"]);
  });
  it("niejednoznaczna cena przy „auto” = błąd wiersza z podpowiedzią", () => {
    const r = parsujCsv("Kod;Cena\nA1;1.234\nA2;1.234,00\n", ";").rekordy;
    const auto = zastosujProfil(r, profil({ kodProducenta: "Kod", cenaZakupuNetto: "Cena" }));
    expect(auto.wiersze.map((w) => [w.l, w.cenaZakupuNetto])).toEqual([[3, 1234]]);
    expect(auto.bledy).toEqual([{ l: 2, powod: `${NIEJEDNOZNACZNA_LICZBA} („1.234”).` }]);
    const przecinek = zastosujProfil(r, { ...profil({ kodProducenta: "Kod", cenaZakupuNetto: "Cena" }), dziesietny: "," });
    expect(przecinek.wiersze.map((w) => w.cenaZakupuNetto)).toEqual([1234, 1234]);
  });
  it("bez nagłówka: numery kolumn, pominięte wiersze", () => {
    const r = parsujCsv("Cennik hurtowni X\nA1;12,50\n", ";").rekordy;
    const m = zastosujProfil(r, profil({ kodProducenta: "#1", cenaZakupuNetto: "#2" }, { naglowek: false, pominWierszy: 1 }));
    expect(m.wiersze[0]).toMatchObject({ l: 2, kodProducenta: "A1", cenaZakupuNetto: 12.5, klucz: "A1" });
  });
  it("walidacja profilu (zod): cena wymagana, EAN albo kod wymagany", () => {
    const baza = { nazwa: "P", kodowanie: "auto", separator: "auto", dziesietny: "auto", naglowek: true, pominWierszy: 0 };
    expect(schematProfilu.safeParse({ ...baza, kolumny: { nazwa: "Nazwa" } }).success).toBe(false);
    expect(schematProfilu.safeParse({ ...baza, kolumny: { cenaZakupuNetto: "Cena", kodProducenta: "Kod" } }).success).toBe(true);
    expect(schematProfilu.safeParse({ ...baza, naglowek: false, kolumny: { cenaZakupuNetto: "Cena", kodProducenta: "#1" } }).success).toBe(false);
  });
});

describe("dopasowanie do produktów: EAN → kod producenta → ręczne", () => {
  const ind = zbudujIndeks(
    [{ id: "p1", ean: EAN1, kodProducenta: "AB-1" }, { id: "p2", ean: null, kodProducenta: "ab 2" }, { id: "p3", ean: null, kodProducenta: "DUP" }, { id: "p4", ean: null, kodProducenta: "dup" }],
    [{ klucz: EAN3, produktId: "p9" }, { klucz: "DUP", produktId: "p4" }],
  );
  it("EAN ma pierwszeństwo przed kodem", () => expect(dopasujWiersz({ ean: EAN1, kodProducenta: "AB2", klucz: EAN1 }, ind)).toEqual({ produktId: "p1", sposob: "ean" }));
  it("kod producenta po normalizacji, gdy EAN nieznany", () => expect(dopasujWiersz({ ean: EAN2, kodProducenta: "AB2", klucz: EAN2 }, ind)).toEqual({ produktId: "p2", sposob: "kod" }));
  it("ręczne powiązanie na końcu", () => expect(dopasujWiersz({ ean: EAN3, kodProducenta: null, klucz: EAN3 }, ind)).toEqual({ produktId: "p9", sposob: "reczne" }));
  it("niejednoznaczny kod → ręczne albo nowe z uwagą", () => {
    expect(dopasujWiersz({ ean: null, kodProducenta: "Dup", klucz: "DUP" }, ind)).toEqual({ produktId: "p4", sposob: "reczne" });
    expect(dopasujWiersz({ ean: null, kodProducenta: "Dup", klucz: "INNY" }, ind)).toMatchObject({ produktId: null, uwaga: expect.stringContaining("2 produktów") });
  });
  it("GTIN: EAN-13 w bazie pasuje do GTIN-14 / zapisu z zerami w cenniku i odwrotnie", () => {
    const i2 = zbudujIndeks([{ id: "a", ean: `0${EAN2}`, kodProducenta: null }, { id: "b", ean: "96385074", kodProducenta: null }], [{ klucz: EAN3, produktId: "c" }]);
    expect(dopasujWiersz({ ean: EAN2, kodProducenta: null, klucz: EAN2 }, i2)).toEqual({ produktId: "a", sposob: "ean" });
    expect(dopasujWiersz({ ean: "000096385074", kodProducenta: null, klucz: "x" }, i2)).toEqual({ produktId: "b", sposob: "ean" });
    // powiązanie ręczne zapisane z kluczem EAN-13 (sprzed normalizacji) nadal działa dla klucza GTIN-14
    expect(dopasujWiersz({ ean: `0${EAN3}`, kodProducenta: null, klucz: `0${EAN3}` }, i2)).toEqual({ produktId: "c", sposob: "reczne" });
  });
  it("skrót raportu zmienia się, gdy zmieni się dopasowanie albo cena", () => {
    const baza = { brakKolumn: [], nowe: [], bledy: [], dopasowane: [{ l: 2, klucz: "K", produktId: "p1", sposob: "kod" as const, cena: 10, nazwa: null, dostepnosc: null, jednostka: null }] };
    expect(skrotRaportu(baza)).toBe(skrotRaportu(structuredClone(baza)));
    expect(skrotRaportu({ ...baza, dopasowane: [{ ...baza.dopasowane[0], cena: 11 }] })).not.toBe(skrotRaportu(baza));
    expect(skrotRaportu({ ...baza, dopasowane: [{ ...baza.dopasowane[0], produktId: "p2" }] })).not.toBe(skrotRaportu(baza));
  });
  it("raport: dopasowane / nowe / błędy; ten sam produkt dwa razy = błąd", () => {
    const csv = `EAN;Kod;Cena\n${EAN1};;10\n;AB1;11\n${EAN2};XYZ;12\n;;13\n`;
    const p = parsujCsv(csv, ";");
    const r = budujRaport(p.rekordy, p.bledy, profil({ ean: "EAN", kodProducenta: "Kod", cenaZakupuNetto: "Cena" }), ind);
    expect(r.dopasowane.map((d) => [d.l, d.produktId, d.sposob])).toEqual([[2, "p1", "ean"]]);
    expect(r.nowe.map((n) => n.l)).toEqual([4]);
    expect(r.bledy.map((b) => b.l)).toEqual([3, 5]);
    expect(r.podglad).toHaveLength(5);
  });
});

const d = (s: string) => new Date(s);
const TERAZ = d("2026-12-05");
const produkt = { id: "p1", kategoriaId: "k1", kategoriaRodzicId: "k0", producentId: "pr1" };
const zakup = (z: number, h = "h1", od = "2026-11-01"): WierszCeny => ({ zakupNetto: z, sprzedazBrutto: null, zrodlo: `hurtownia:${h}`, hurtowniaId: h, obowiazujeOd: d(od) });
const m = (zakres: WierszMarzy["zakres"], cel: string | null, proc: number | null, od = "2026-01-01"): WierszMarzy => ({
  zakres, marzaProc: proc, obowiazujeOd: d(od),
  kategoriaId: zakres === "KATEGORIA" ? cel : null, producentId: zakres === "PRODUCENT" ? cel : null, produktId: zakres === "PRODUKT" ? cel : null,
});

describe("marże", () => {
  it("brak reguł (stan domyślny) → brak marży", () => expect(wybierzMarze([], produkt, TERAZ)).toBeNull());
  it("kolejność: produkt → producent → kategoria → kategoria nadrzędna → globalna", () => {
    const wszystkie = [m("GLOBALNA", null, 1), m("KATEGORIA", "k0", 2), m("KATEGORIA", "k1", 3), m("PRODUCENT", "pr1", 4), m("PRODUKT", "p1", 5)];
    expect(wybierzMarze(wszystkie, produkt, TERAZ)?.proc).toBe(5);
    expect(wybierzMarze(wszystkie.slice(0, 4), produkt, TERAZ)?.zakres).toBe("PRODUCENT");
    expect(wybierzMarze(wszystkie.slice(0, 3), produkt, TERAZ)?.proc).toBe(3);
    expect(wybierzMarze(wszystkie.slice(0, 2), produkt, TERAZ)?.proc).toBe(2);
    expect(wybierzMarze(wszystkie.slice(0, 1), produkt, TERAZ)?.zakres).toBe("GLOBALNA");
  });
  it("historia: obowiązuje najnowszy wiersz, null wyłącza, przyszłe daty nie działają", () => {
    expect(wybierzMarze([m("PRODUKT", "p1", 5, "2026-01-01"), m("PRODUKT", "p1", 7, "2026-06-01")], produkt, TERAZ)?.proc).toBe(7);
    expect(wybierzMarze([m("PRODUKT", "p1", 5), m("PRODUKT", "p1", null, "2026-06-01"), m("GLOBALNA", null, 1)], produkt, TERAZ)?.zakres).toBe("GLOBALNA");
    expect(wybierzMarze([m("PRODUKT", "p1", 5, "2027-01-01")], produkt, TERAZ)).toBeNull();
  });
  it("reguła innego produktu nie działa", () => expect(wybierzMarze([m("PRODUKT", "p2", 5)], produkt, TERAZ)).toBeNull());
  it("remis obowiazujeOd: wygrywa nowszy wpis (utworzono), niezależnie od kolejności", () => {
    const stara = { ...m("PRODUKT", "p1", 5, "2026-06-01"), utworzono: d("2026-06-01T08:00:00Z") };
    const nowa = { ...m("PRODUKT", "p1", 7, "2026-06-01"), utworzono: d("2026-06-01T09:00:00Z") };
    expect(wybierzMarze([stara, nowa], produkt, TERAZ)?.proc).toBe(7);
    expect(wybierzMarze([nowa, stara], produkt, TERAZ)?.proc).toBe(7);
  });
});

describe("cena sprzedaży – kolejność źródeł (sekcja 6) i brak danych", () => {
  const reguly = [m("GLOBALNA", null, 20)];
  it("hurtownia + marża + VAT → brutto (najtańsza aktualna cena hurtowni)", () => {
    const c = cenaSprzedazy({ ceny: [zakup(1000, "h1"), zakup(900, "h2"), zakup(800, "h2", "2026-10-01")], reguly, produkt, vatProc: 8, teraz: TERAZ });
    expect(c).toMatchObject({ brutto: 1166.4, netto: 1080, zakupNetto: 900, zrodlo: "hurtownia:h2" });
  });
  it("brak reguły marży → wycena po kontakcie (bez przejścia do ceny ręcznej)", () => {
    const reczna: WierszCeny = { zakupNetto: null, sprzedazBrutto: 5000, zrodlo: "rynkowa+5%", hurtowniaId: null, obowiazujeOd: d("2026-11-01") };
    const c = cenaSprzedazy({ ceny: [zakup(1000), reczna], reguly: [], produkt, vatProc: 23, teraz: TERAZ });
    expect(c.brutto).toBeNull();
    expect(kwota(c.brutto)).toBe(WYCENA_PO_KONTAKCIE);
    expect("powod" in c && c.powod).toContain("marży");
  });
  it("brak stawki VAT → wycena po kontakcie", () => {
    const c = cenaSprzedazy({ ceny: [zakup(1000)], reguly, produkt, vatProc: null, teraz: TERAZ });
    expect(c.brutto).toBeNull();
    expect("powod" in c && c.powod).toContain("VAT");
  });
  it("brak cennika hurtowni → cena z panelu (rynkowa + 5%)", () => {
    const c = cenaSprzedazy({ ceny: [{ zakupNetto: null, sprzedazBrutto: 5250, zrodlo: "rynkowa+5%", hurtowniaId: null, obowiazujeOd: d("2026-11-01") }], reguly: [], produkt, vatProc: null, teraz: TERAZ });
    expect(c).toMatchObject({ brutto: 5250, zrodlo: "rynkowa+5%" });
  });
  it("brak jakiejkolwiek ceny → wycena po kontakcie", () => {
    const c = cenaSprzedazy({ ceny: [], reguly, produkt, vatProc: 23, teraz: TERAZ });
    expect(kwota(c.brutto)).toBe(WYCENA_PO_KONTAKCIE);
  });
  it("cena hurtowni z przyszłą datą jeszcze nie obowiązuje", () => {
    expect(cenaSprzedazy({ ceny: [zakup(1000, "h1", "2027-01-01")], reguly, produkt, vatProc: 23, teraz: TERAZ }).brutto).toBeNull();
  });
  it("kwoty dokładnie, ROUND_HALF_UP, bez podwójnego zaokrąglenia", () => {
    expect(doGrosza(1.005)).toBe(1.01);
    expect(doGrosza(2.675)).toBe(2.68);
    // 1,15 zł + 30% = 1,495 → 1,50 netto (Math.round(1.15*1.3*100) dałby 1,49)
    const c = cenaSprzedazy({ ceny: [zakup(1.15)], reguly: [m("GLOBALNA", null, 30)], produkt, vatProc: 23, teraz: TERAZ });
    // brutto z niezaokrąglonego netto: 1,495 × 1,23 = 1,83885 → 1,84 (z zaokrąglonego 1,50 wyszłoby 1,85)
    expect(c).toMatchObject({ netto: 1.5, brutto: 1.84 });
  });
  it("remis obowiazujeOd ceny hurtowni: nowszy wpis wygrywa", () => {
    const a = { ...zakup(100, "h1", "2026-11-01"), utworzono: d("2026-11-01T10:00:00Z") };
    const b = { ...zakup(120, "h1", "2026-11-01"), utworzono: d("2026-11-02T10:00:00Z") };
    expect(aktualneZakupy([b, a], TERAZ)[0].zakupNetto).toBe(120);
    expect(aktualneZakupy([a, b], TERAZ)[0].zakupNetto).toBe(120);
  });
  it("nieaktywna hurtownia pomijana; demo z wybranego wiersza w wyniku", () => {
    const c = cenaSprzedazy({ ceny: [{ ...zakup(500, "h1"), hurtowniaAktywna: false }, { ...zakup(900, "h2"), demo: true }], reguly, produkt, vatProc: 8, teraz: TERAZ });
    expect(c).toMatchObject({ zakupNetto: 900, zrodlo: "hurtownia:h2", demo: true });
    const tylkoNieaktywna = cenaSprzedazy({ ceny: [{ ...zakup(500, "h1"), hurtowniaAktywna: false }], reguly, produkt, vatProc: 8, teraz: TERAZ });
    expect(tylkoNieaktywna).toMatchObject({ brutto: null, zakupNetto: null, demo: false });
  });
  it("VAT z konfiguracji: brak / zła wartość = null", () => {
    expect(vatZKonfiguracji(null)).toBeNull();
    expect(vatZKonfiguracji({ proc: null })).toBeNull();
    expect(vatZKonfiguracji({ proc: "23" })).toBeNull();
    expect(vatZKonfiguracji({ proc: 8 })).toBe(8);
  });
});

describe("daty obowiązywania w strefie Europe/Warsaw", () => {
  it("RRRR-MM-DD → północ w Polsce (zima +1 h, lato +2 h); zły dzień = null", () => {
    expect(polnocWarszawy("2026-12-01")?.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(polnocWarszawy("2026-07-01")?.toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(polnocWarszawy("2027-02-31")).toBeNull();
  });
  it("„dziś” według kalendarza w Polsce, nie UTC", () => {
    expect(dzienWarszawa(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");
  });
});

describe("zamówienia do hurtowni (szkielet)", () => {
  const produkty = [{ id: "p1", slug: "kociol", ean: EAN1, kodProducenta: "K1" }, { id: "p2", slug: "zawor", ean: null, kodProducenta: "Z1" }];
  const bom = [
    { nazwa: "Kocioł", ilosc: 1, jednostka: "szt.", rodzaj: "urzadzenie", slug: "kociol", cena: null, demo: true },
    { nazwa: "Zawór", ilosc: 2, jednostka: "szt.", rodzaj: "osprzet", slug: "zawor", cena: null, demo: true },
    { nazwa: "Montaż", ilosc: 1, jednostka: "kpl.", rodzaj: "montaz", cena: null, demo: true },
    { nazwa: "Czopuch", ilosc: 1, jednostka: "szt.", rodzaj: "komin", cena: null, demo: true },
  ];
  it("pozycje z BOM bez prac montażowych; brak ceny = do weryfikacji", () => {
    const r = pozycjeZBom(bom, produkty, new Map([["p1", 1000]]));
    expect(r.bledy).toEqual([]);
    expect(r.pozycje.map((p) => [p.nazwa, p.produktId, p.cenaZakupuNetto])).toEqual([["Kocioł", "p1", 1000], ["Zawór", "p2", null], ["Czopuch", null, null]]);
    expect(r.pozycje[2].uwaga).toContain("produkt do wskazania");
    expect(sumaNetto(r.pozycje)).toBeNull();
    expect(sumaNetto([{ ilosc: 2, cenaZakupuNetto: 10.05 }, { ilosc: 1, cenaZakupuNetto: 1 }])).toBe(21.1);
    // dokładnie i raz zaokrąglone: 3 × 0,335 = 1,005 → 1,01; 1,5 × 0,0451 = 0,06765 → 0,07
    expect(sumaNetto([{ ilosc: 3, cenaZakupuNetto: 0.335 }])).toBe(1.01);
    expect(sumaNetto([{ ilosc: 1.5, cenaZakupuNetto: 0.0451 }])).toBe(0.07);
  });
  it("brak BOM → błąd", () => expect(pozycjeZBom(null, produkty, new Map()).bledy).toHaveLength(1));
  it("przejścia statusów", () => {
    expect(sprawdzPrzejscie("SZKIC", "DO_WYSLANIA", { pozycji: 1, bezCeny: 0 }).ok).toBe(true);
    expect(sprawdzPrzejscie("SZKIC", "DOSTARCZONE", { pozycji: 1, bezCeny: 0 }).ok).toBe(false);
    expect(sprawdzPrzejscie("SZKIC", "DO_WYSLANIA", { pozycji: 0, bezCeny: 0 }).ok).toBe(false);
    const bezCeny = sprawdzPrzejscie("SZKIC", "DO_WYSLANIA", { pozycji: 3, bezCeny: 1 });
    expect(bezCeny.ok).toBe(false);
    expect(!bezCeny.ok && bezCeny.blad).toContain("bez ceny zakupu");
    expect(sprawdzPrzejscie("SZKIC", "ANULOWANE", { pozycji: 3, bezCeny: 1 }).ok).toBe(true);
    expect(sprawdzPrzejscie("ANULOWANE", "SZKIC", { pozycji: 1, bezCeny: 0 }).ok).toBe(false);
  });
  it("CSV: BOM, średnik, przecinek dziesiętny, ochrona przed formułami", () => {
    const csv = csvZamowienia({ numer: "ZH-1", pozycje: [{ produktId: null, nazwa: "=SUMA(A1)", ilosc: 1.5, jednostka: "mb", ean: null, kodProducenta: "K;1", cenaZakupuNetto: 12.5, uwaga: null }] });
    expect(csv.startsWith("﻿numer_zamowienia;lp;")).toBe(true);
    expect(csv).toContain('ZH-1;1;;"K;1";\'=SUMA(A1);1,5;mb;12,5;');
  });
});
