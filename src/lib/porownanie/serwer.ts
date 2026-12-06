import "server-only";
import { dobierz } from "@/lib/dobor";
import { daneZParametrow, kominZParametru } from "@/lib/parametry";
import { lokalizacja } from "@/lib/regiony/serwer";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";
import { szacunekDotacji } from "@/lib/dotacje/reguly";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { dozwoloneWRegionie, niedozwolone } from "@/lib/antysmog/reguly";
import { zbudujZestaw, type Zestaw } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { schematyDoDoboru, wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { nosnikiPorownania, type NosnikPorownania } from "@/lib/silnik/wspolczynniki";
import type { Klasa, Produkt } from "@/lib/typy";
import { cenyKlienta, horyzontZ, obliczPorownanie, sprawnoscZAtrybutu } from "./obliczenia";
import { technologie } from "./technologie";

type SP = Record<string, string | string[] | undefined>;
const klasy: Klasa[] = ["budzet", "srednia", "premium"];
const param = (sp: SP, k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) ?? "";
const liczba = (sp: SP, k: string) => { const n = parseFloat(param(sp, k).replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };

/**
 * Porównanie źródeł ciepła dla domu z parametrów adresu (sekcja 8a) – wspólne dla strony, PDF i załącznika do zapytania.
 * Założenia (ceny, sprawności, horyzont) z panelu nadzoru; klient może je nadpisać parametrami cena_* i lata.
 */
export async function porownanieZParametrow(sp: SP, teraz = new Date()) {
  const dane = daneZParametrow(sp);
  const [wsp, schematy, katalog] = await Promise.all([wspolczynnikiDoboru(), schematyDoDoboru(), pobierzKatalog()]);
  const wynik = dobierz(dane, wsp);
  const lok = await lokalizacja(dane.kodPocztowy);
  const komin = kominZParametru(sp);
  const woj = lok?.wojewodztwo ?? "";
  const powiat = lok?.powiat ?? "";
  // Ceny klienta w zakresie z panelu; spoza zakresu – pomijane (cena z panelu), lista w `bledyCen`.
  const { ceny: zKlienta, bledy: bledyCen } = cenyKlienta((k) => param(sp, k));
  const ceny = Object.fromEntries(nosnikiPorownania.map((n) => [n, zKlienta[n] ?? wsp.porownanie.cenyEnergii[n]])) as Record<NosnikPorownania, number | null>;
  // Horyzont: klienta (parametr „lata”) albo z panelu; brak obu = null → „Horyzont do weryfikacji” (bez kosztu łącznego i wykresu).
  const horyzontKlienta = horyzontZ(liczba(sp, "lata"), null);
  const horyzont = horyzontZ(horyzontKlienta, wsp.porownanie.horyzontLat);
  const zrodloHoryzontu = horyzontKlienta != null ? "klient" : wsp.zrodla["porownanie.horyzont"];
  const godziny = wsp.rownowazneGodziny;
  const energiaCieplaKWh = godziny && wynik.mocCoKw != null ? wynik.mocCoKw * godziny : null;
  const temp = wynik.temperaturaZasilania === "W35" ? "W35" : "W55";

  const [stawki, regulaDotacji, regulyRegionu] = await Promise.all([stawkiDoWyceny(lok ? woj : null), regulaDotacjiNaDzien(teraz), regulyAntysmogowe(lok ? woj : null)]);
  const dozwolony = (p: Produkt) => !niedozwolone(dozwoloneWRegionie({ kategoria: p.kategoria, ekoprojekt: p.ekoprojekt }, regulyRegionu, lok ? woj : null, lok?.gmina, teraz));
  const sprDomyslne = wsp.porownanie.sprawnosci;
  const wiersze = technologie.map((t) => {
    let zestaw: Zestaw | null = null;
    for (const klasa of klasy) {
      if (wynik.mocKw == null) break;
      zestaw = zbudujZestaw({ kategoria: t.kategoria, mocKw: wynik.mocKw, klasa, woj, powiat, komin, stawki, regulaDotacji, data: teraz, dozwolony, schematy, ogrzewanie: dane.ogrzewanie, cwuZasobnikL: wynik.cwu.zasobnikL, katalog });
      if (zestaw) break;
    }
    const kluczSpr = t.klucz === "pompa" ? (temp === "W35" ? "scop35" : "scop55") : "sprawnosc";
    // Jednostka z definicji atrybutu kategorii – bez niej (albo niezgodna z wartością) karta = brak danych.
    const jednostka = katalog.atrybutyKategorii[t.kategoria]?.find((a) => a.klucz === kluczSpr)?.jednostka;
    const zAtrybutu = (p: Produkt | null | undefined) => (p ? sprawnoscZAtrybutu(p.atrybuty[kluczSpr], jednostka, t.klucz === "pompa" ? "scop" : "sprawnosc") : null);
    const wzor = zestaw?.produkt ?? katalog.produktyKategorii(t.kategoria).find((p) => zAtrybutu(p) != null) ?? null;
    const zKarty = zAtrybutu(wzor);
    const niejednoznaczna = zKarty == null && wzor != null && typeof wzor.atrybuty[kluczSpr] === "number";
    const domyslna = t.klucz === "pompa" ? (temp === "W35" ? sprDomyslne.pompaScop35 : sprDomyslne.pompaScop55) : sprDomyslne[t.klucz];
    const sprawnosc = zKarty ?? domyslna;
    const zrodloSprawnosci = zKarty != null ? "karta urządzenia"
      : domyslna != null ? `wartość domyślna z panelu${niejednoznaczna ? " (wartość z karty niejednoznaczna – sprawdź jednostkę)" : ""}`
      : niejednoznaczna ? "brak danych (wartość z karty niejednoznaczna – sprawdź jednostkę)" : "brak danych";
    const szacunek = zestaw?.szacunekDotacji ?? szacunekDotacji(regulaDotacji, { kategoria: t.kategoria, data: teraz, zMontazem: true });
    const przepisy = dozwoloneWRegionie({ kategoria: t.kategoria, ekoprojekt: zestaw?.produkt.ekoprojekt }, regulyRegionu, lok ? woj : null, lok?.gmina, teraz);
    return { t, zestaw, wzor, sprawnosc, zrodloSprawnosci, zakup: zestaw?.suma ?? null, dotacja: szacunek.kwota, szacunek, przepisy };
  });

  const paliwo = dane.paliwo;
  const kWh = paliwo !== "nie_wiem" ? wsp.paliwa[paliwo].kWhNaJednostke : null;
  const obliczenia = obliczPorownanie({
    technologie: wiersze.map((w) => ({ klucz: w.t.klucz, nosnik: w.t.nosnik, zakup: w.zakup, sprawnosc: w.sprawnosc })),
    energiaCieplaKWh, ceny, horyzont,
    obecne: { energiaPaliwaKWh: paliwo !== "nie_wiem" && dane.zuzycie && kWh != null ? dane.zuzycie * kWh : null, nosnik: paliwo !== "nie_wiem" ? paliwo : null },
  });
  const zrodloCen = Object.fromEntries(nosnikiPorownania.map((n) => [n, zKlienta[n] != null ? "klient" : wsp.porownanie.cenyEnergii[n] != null ? wsp.zrodla["porownanie.ceny_energii"] : "brak"])) as Record<NosnikPorownania, string>;
  return {
    dane, wynik, lok, komin, ceny, zKlienta, bledyCen, zrodloCen, horyzont, horyzontKlienta, zrodloHoryzontu, godziny, energiaCieplaKWh, temp, wsp, katalog,
    wiersze: wiersze.map((w) => ({ ...w, ...obliczenia.technologie.find((x) => x.klucz === w.t.klucz)! })),
    wykres: obliczenia.wykres, obecnyRoczny: obliczenia.obecnyRoczny,
    demo: Boolean(wynik.demo || lok?.demo || wsp.zrodla["porownanie.ceny_energii"] === "demo" || zrodloHoryzontu === "demo" || wiersze.some((w) => w.zestaw?.bom.some((b) => b.demo))),
  };
}

export type DanePorownania = Awaited<ReturnType<typeof porownanieZParametrow>>;
