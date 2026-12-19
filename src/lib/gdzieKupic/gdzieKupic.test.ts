import { describe, expect, it } from "vitest";
import { czytajFeed, dostepnoscZFeedu, linkPartnerski, tekstXml } from "./feed";
import { czyAktualna, ofert, ofertyDoPokazania, podsumuj, wSklepach, miejsceZParametru, type OfertaPubliczna } from "./oferty";
import { podpowiedzPoNazwie } from "./dopasowanie";
import { ofertyPokazowe, DOMENA_DEMO } from "./demo";
import { robot, wLimicieKlikniec } from "./limit";

const enc = (s: string) => new TextEncoder().encode(s);
const teraz = new Date("2026-12-11T12:00:00Z");
const o = (x: Partial<OfertaPubliczna>): OfertaPubliczna => ({
  id: "x", sklep: "S", cenaBrutto: 1000, kosztDostawy: null, dostawaOpis: null, dostepnosc: "DOSTEPNY", aktualizacja: teraz, waznoscGodzin: 72, demo: false, ...x,
});

describe("feed Ceneo XML", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<offers xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="1">
  <group name="other">
    <o id="P-1" url="https://sklep.pl/p/1?a=1&amp;b=2" price="4699.00" avail="1" stock="3">
      <cat><![CDATA[Pompy ciepła]]></cat>
      <name><![CDATA[Pompa ciepła X 8 kW]]></name>
      <attrs><a name="Producent"><![CDATA[Firma]]></a><a name="EAN"><![CDATA[5901234123457]]></a><a name="Kod_producenta"><![CDATA[X-8]]></a></attrs>
    </o>
    <o id="P-2" url="javascript:alert(1)" price="100"><name>Zły</name></o>
    <o id="P-3" url="https://sklep.pl/p/3" price="abc"><name>Bez ceny</name></o>
    <o id="P-1" url="https://sklep.pl/p/1b" price="1"><name>Duplikat</name></o>
  </group>
</offers>`;
  const w = czytajFeed(enc(xml));
  it("odczytuje pozycję z EAN, kodem, ceną i dostępnością", () => {
    expect(w.format).toBe("ceneo");
    expect(w.pozycje).toHaveLength(1);
    expect(w.pozycje[0]).toMatchObject({ klucz: "P-1", ean: "5901234123457", kodProducenta: "X-8", nazwa: "Pompa ciepła X 8 kW", cenaBrutto: 4699, url: "https://sklep.pl/p/1?a=1&b=2", dostepnosc: "DOSTEPNY" });
  });
  it("odrzuca niebezpieczny URL, brak ceny i powtórzony identyfikator", () => {
    expect(w.bledy.map((b) => b.powod).join(" | ")).toMatch(/adres oferty.*cena brutto.*Powtórzony/s);
  });
});

describe("feed Google Merchant", () => {
  const rss = `<?xml version="1.0"?><rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel>
  <item><g:id>G1</g:id><g:title>Kocioł Y &amp; Z</g:title><g:link>https://sklep.pl/y</g:link><g:price>12 999,00 PLN</g:price>
  <g:sale_price>11999.00 PLN</g:sale_price><g:availability>out of stock</g:availability><g:gtin>40123455</g:gtin><g:mpn>Y1</g:mpn>
  <g:shipping><g:country>PL</g:country><g:price>0.00 PLN</g:price></g:shipping></item>
  </channel></rss>`;
  it("bierze cenę promocyjną, dostawę i dostępność", () => {
    const w = czytajFeed(enc(rss));
    expect(w.format).toBe("google");
    expect(w.pozycje[0]).toMatchObject({ klucz: "G1", nazwa: "Kocioł Y & Z", cenaBrutto: 11999, kosztDostawy: 0, dostepnosc: "NIEDOSTEPNY", ean: "40123455", kodProducenta: "Y1" });
  });
});

describe("feed CSV", () => {
  it("czyta nagłówek, polskie liczby i Windows-1250", () => {
    const tekst = "id;ean;kod_producenta;nazwa;cena_brutto;url;dostepnosc;koszt_dostawy\nA1;;K-1;Pompa ciepła;4 699,00;https://s.pl/a;dostępny;49,90\n;5901234123457;;Bez id;100;https://s.pl/b;;\n";
    const w = czytajFeed(enc(tekst));
    expect(w.format).toBe("csv");
    expect(w.pozycje.map((p) => [p.klucz, p.cenaBrutto, p.kosztDostawy, p.dostepnosc])).toEqual([["A1", 4699, 49.9, "DOSTEPNY"], ["ean:5901234123457", 100, null, "BRAK_INFORMACJI"]]);
  });
  it("bez wymaganych kolumn – błąd z listą kolumn", () => {
    const w = czytajFeed(enc("nazwa;cena\nx;1\n"));
    expect(w.pozycje).toHaveLength(0);
    expect(w.bledy[0].powod).toMatch(/cena_brutto/);
  });
});

describe("pomocnicze feedu", () => {
  it("encje i CDATA", () => expect(tekstXml("A &amp; B &#322; &#x142;")).toBe("A & B ł ł"));
  it("dostępność: kody Ceneo, Google, opisy, nieznane", () => {
    expect(["1", "3", "7", "14", "90", "99", "preorder", "in_stock", "coś"].map(dostepnoscZFeedu)).toEqual(["DOSTEPNY", "DO_3_DNI", "DO_TYGODNIA", "POWYZEJ_TYGODNIA", "NA_ZAMOWIENIE", "BRAK_INFORMACJI", "NA_ZAMOWIENIE", "DOSTEPNY", "BRAK_INFORMACJI"]);
  });
  it("link partnerski z szablonu; zły szablon = brak linku", () => {
    expect(linkPartnerski("https://s.pl/a?x=1", "https://siec.pl/k?id=7&url={url}")).toBe("https://siec.pl/k?id=7&url=https%3A%2F%2Fs.pl%2Fa%3Fx%3D1");
    expect(linkPartnerski("https://s.pl/a", null)).toBe("https://s.pl/a");
    expect(linkPartnerski("https://s.pl/a", "https://siec.pl/bez-miejsca")).toBeNull();
    expect(linkPartnerski("https://s.pl/a", "javascript:{url}")).toBeNull();
  });
  it("{klik} = identyfikator kliknięcia jako subID; bez kliknięcia pusty, niebezpieczny pominięty", () => {
    expect(linkPartnerski("https://s.pl/a", "https://siec.pl/k?u={url}&subid={klik}", "ckl123abc")).toBe("https://siec.pl/k?u=https%3A%2F%2Fs.pl%2Fa&subid=ckl123abc");
    expect(linkPartnerski("https://s.pl/a", "https://siec.pl/k?u={url}&subid={klik}")).toBe("https://siec.pl/k?u=https%3A%2F%2Fs.pl%2Fa&subid=");
    expect(linkPartnerski("https://s.pl/a", "https://siec.pl/k?u={url}&subid={klik}", "x&y=1")).toBe("https://siec.pl/k?u=https%3A%2F%2Fs.pl%2Fa&subid=");
  });
});

describe("oferty na stronie", () => {
  it("nieaktualne i niedostępne znikają; kolejność wyłącznie po cenie", () => {
    const lista = [
      o({ id: "drogi", sklep: "B", cenaBrutto: 5000 }),
      o({ id: "tani", sklep: "A", cenaBrutto: 4000 }),
      o({ id: "stary", sklep: "C", cenaBrutto: 100, aktualizacja: new Date(teraz.getTime() - 73 * 3600_000) }),
      o({ id: "brak", sklep: "D", cenaBrutto: 50, dostepnosc: "NIEDOSTEPNY" }),
      o({ id: "rowny", sklep: "E", cenaBrutto: 4000, kosztDostawy: 0 }),
    ];
    expect(ofertyDoPokazania(lista, teraz).map((x) => x.id)).toEqual(["rowny", "tani", "drogi"]);
    expect(podsumuj(lista, teraz)).toMatchObject({ od: 4000, liczba: 3, demo: false });
    expect(podsumuj([], teraz)).toBeNull();
  });
  it("ważność źródła liczona w godzinach", () => {
    expect(czyAktualna(o({ aktualizacja: new Date(teraz.getTime() - 5 * 3600_000), waznoscGodzin: 6 }), teraz)).toBe(true);
    expect(czyAktualna(o({ aktualizacja: new Date(teraz.getTime() - 7 * 3600_000), waznoscGodzin: 6 }), teraz)).toBe(false);
  });
  it("odmiana", () => {
    expect([1, 2, 5, 12, 22, 25].map(ofert)).toEqual(["1 ofertę", "2 oferty", "5 ofert", "12 ofert", "22 oferty", "25 ofert"]);
    expect([1, 3].map(wSklepach)).toEqual(["w 1 sklepie", "w 3 sklepach"]);
  });
  it("miejsce kliknięcia tylko z listy", () => {
    expect(miejsceZParametru("karta")).toBe("karta");
    expect(miejsceZParametru("<script>")).toBeNull();
  });
});

describe("dane pokazowe", () => {
  it("tylko produkty demo z ceną, sklepy fikcyjne w domenie .invalid", () => {
    const x = ofertyPokazowe({ slug: "a", cenaBrutto: 10000, demo: true }, teraz);
    expect(x.map((y) => y.cenaBrutto)).toEqual([9700, 10000, 10400]);
    expect(x.every((y) => y.demo && y.sklep.startsWith("Sklep pokazowy") && new URL(y.url).hostname === DOMENA_DEMO)).toBe(true);
    expect(ofertyPokazowe({ slug: "a", cenaBrutto: 10000, demo: false })).toEqual([]);
    expect(ofertyPokazowe({ slug: "a", cenaBrutto: null, demo: true })).toEqual([]);
  });
});

describe("podpowiedź dopasowania po nazwie", () => {
  const p = [{ id: "1", producent: "Firma", model: "X 8" }, { id: "2", producent: "Firma", model: "X 8 Plus" }, { id: "3", producent: "Inna", model: "X 8" }];
  it("producent i model w nazwie, dłuższy model wygrywa", () => {
    expect(podpowiedzPoNazwie("Pompa ciepła FIRMA X-8 Plus 230V", p)?.id).toBe("2");
    expect(podpowiedzPoNazwie("Pompa ciepła Firma X 8", p)?.id).toBe("1");
    expect(podpowiedzPoNazwie("Coś zupełnie innego", p)).toBeNull();
  });
});

describe("licznik przejść", () => {
  it("roboty pomijane", () => {
    expect(robot("Googlebot/2.1")).toBe(true);
    expect(robot(null)).toBe(true);
    expect(robot("Mozilla/5.0 (Windows NT 10.0) Chrome/130")).toBe(false);
  });
  it("limit na IP i ofertę w oknie godzinowym", () => {
    const t0 = 1_000_000;
    const wyniki = Array.from({ length: 7 }, () => wLimicieKlikniec("1.2.3.4", "oferta-test", t0));
    expect(wyniki.filter(Boolean)).toHaveLength(5);
    expect(wLimicieKlikniec("1.2.3.4", "oferta-test", t0 + 3600_001)).toBe(true);
  });
});
