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
import { horyzontZ, obliczPorownanie } from "./obliczenia";
import { technologie } from "./technologie";

type SP = Record<string, string | string[] | undefined>;
const klasy: Klasa[] = ["budzet", "srednia", "premium"];
const param = (sp: SP, k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) ?? "";
const liczba = (sp: SP, k: string) => { const n = parseFloat(param(sp, k).replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };

/** Domyślny horyzont, gdy panel nie ma wartości: przykład ze specyfikacji (sekcja 8a). */
export const HORYZONT_SPEC = 15;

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
  const zKlienta = Object.fromEntries(nosnikiPorownania.map((n) => [n, liczba(sp, `cena_${n}`)])) as Record<NosnikPorownania, number | null>;
  const ceny = Object.fromEntries(nosnikiPorownania.map((n) => [n, zKlienta[n] ?? wsp.porownanie.cenyEnergii[n]])) as Record<NosnikPorownania, number | null>;
  const horyzont = horyzontZ(liczba(sp, "lata"), wsp.porownanie.horyzontLat) ?? HORYZONT_SPEC;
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
    const wzor = zestaw?.produkt ?? katalog.produktyKategorii(t.kategoria).find((p) => typeof p.atrybuty[kluczSpr] === "number") ?? null;
    const surowa = wzor?.atrybuty[kluczSpr];
    const zKarty = typeof surowa === "number" ? (t.klucz === "pompa" ? surowa : surowa / 100) : null;
    const domyslna = t.klucz === "pompa" ? (temp === "W35" ? sprDomyslne.pompaScop35 : sprDomyslne.pompaScop55) : sprDomyslne[t.klucz];
    const sprawnosc = zKarty ?? domyslna;
    const zrodloSprawnosci = zKarty != null ? "karta urządzenia" : domyslna != null ? "wartość domyślna z panelu" : "brak danych";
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
    dane, wynik, lok, komin, ceny, zrodloCen, horyzont, godziny, energiaCieplaKWh, temp, wsp, katalog,
    wiersze: wiersze.map((w) => ({ ...w, ...obliczenia.technologie.find((x) => x.klucz === w.t.klucz)! })),
    wykres: obliczenia.wykres, obecnyRoczny: obliczenia.obecnyRoczny,
    demo: Boolean(wynik.demo || lok?.demo || wsp.zrodla["porownanie.ceny_energii"] === "demo" || wiersze.some((w) => w.zestaw?.bom.some((b) => b.demo))),
  };
}

export type DanePorownania = Awaited<ReturnType<typeof porownanieZParametrow>>;
