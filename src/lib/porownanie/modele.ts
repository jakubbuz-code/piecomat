/**
 * Porównanie modeli „jak telefony”: wiersze parametrów pogrupowane (moc, efektywność, wymiary, hałas, ceny, dotacja…),
 * filtry i sortowanie listy kategorii. Czyste funkcje – bez bazy, testowalne.
 *
 * Zasady:
 * - pokazujemy tylko parametry, które są w danych; brak wartości = „do weryfikacji” (niczego nie zgadujemy),
 * - „lepsza wartość” wyróżniana wyłącznie tam, gdzie kierunek jest jednoznaczny (cena, SCOP, sprawność, hałas,
 *   gwarancja – zgodnie z kierunkiem z definicji atrybutu); moc, czynnik, klasa itp. bez wyróżnienia,
 * - kolejność nigdy nie zależy od prowizji ani reklam (moduł nie zna stawek partnerów).
 */
import type { DefinicjaAtrybutu, Produkt, TakNie } from "@/lib/typy";
import { DO_WERYFIKACJI, kw, kwota, lata, data as dataPL } from "@/lib/format";
import { etykietaKlasy } from "@/lib/zestawy";

export const MAKS_POROWNANIA = 4;
const WZOR_SLUGA = /^[a-z0-9-]{1,120}$/;

/** „?m=slug1,slug2” → poprawne, unikalne slugi (maks. 4). */
export function slugiZParametru(v: string | null | undefined): string[] {
  const wynik: string[] = [];
  for (const s of (v ?? "").split(",").map((x) => x.trim().toLowerCase())) {
    if (WZOR_SLUGA.test(s) && !wynik.includes(s)) wynik.push(s);
    if (wynik.length >= MAKS_POROWNANIA) break;
  }
  return wynik;
}

export const adresPorownania = (slugi: readonly string[]) => `/porownaj/modele?m=${slugi.map(encodeURIComponent).join(",")}`;

// ───────── wyróżnienie lepszej wartości ─────────

export type Kierunek = "wiecej_lepiej" | "mniej_lepiej";

/** Która komórka jest „lepsza”: tylko przy ≥ 2 znanych, różnych wartościach. Remis na najlepszej = obie wyróżnione. */
export function lepszeWartosci(liczby: (number | null)[], kierunek: Kierunek | undefined): boolean[] {
  const znane = liczby.filter((x): x is number => x != null);
  if (!kierunek || znane.length < 2) return liczby.map(() => false);
  const min = Math.min(...znane), max = Math.max(...znane);
  if (min === max) return liczby.map(() => false);
  const cel = kierunek === "wiecej_lepiej" ? max : min;
  return liczby.map((x) => x === cel);
}

// ───────── wiersze porównania ─────────

export interface KomorkaPorownania { tekst: string; lepsza: boolean; brak: boolean }
export interface WierszPorownania { klucz: string; etykieta: string; komorki: KomorkaPorownania[]; rozne: boolean; kierunek?: Kierunek; podpowiedz?: string }
export interface GrupaPorownania { klucz: string; tytul: string; wiersze: WierszPorownania[]; uwaga?: string }

/** Dane o ofertach sklepów potrzebne w porównaniu (podsumowanie aktualnych ofert). */
export interface OfertyModelu { od: number; liczba: number; demo: boolean; aktualizacja?: Date | null }

export const tnNaTekst = (v: TakNie): string => (v === "tak" ? "tak" : v === "nie" ? "nie" : DO_WERYFIKACJI);

const czyBrak = (t: string) => t === DO_WERYFIKACJI || t === "brak danych" || t === "brak aktualnych ofert";

function wiersz(klucz: string, etykieta: string, teksty: string[], liczby?: (number | null)[], kierunek?: Kierunek, podpowiedz?: string): WierszPorownania {
  const lepsze = liczby ? lepszeWartosci(liczby, kierunek) : teksty.map(() => false);
  return {
    klucz, etykieta, kierunek, podpowiedz,
    komorki: teksty.map((tekst, i) => ({ tekst, lepsza: lepsze[i], brak: czyBrak(tekst) })),
    rozne: new Set(teksty).size > 1,
  };
}

const liczbaAtr = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Wartość atrybutu jako tekst: liczba po polsku z jednostką, tak/nie, tekst; brak = „do weryfikacji”. */
export function tekstAtrybutu(v: number | string | boolean | null | undefined, jednostka?: string): string {
  if (v == null || v === "") return DO_WERYFIKACJI;
  if (typeof v === "boolean") return v ? "tak" : "nie";
  if (typeof v === "number") return `${v.toLocaleString("pl-PL")}${jednostka ? ` ${jednostka}` : ""}`;
  return jednostka && /^-?\d+([.,]\d+)?$/.test(v) ? `${v} ${jednostka}` : v;
}

/** Do której grupy trafia atrybut kategorii (po kluczu). Nieznane klucze – „Inne parametry”. */
const GRUPA_ATRYBUTU: Record<string, string> = {
  scop35: "efektywnosc", scop55: "efektywnosc", klasa3555: "efektywnosc", sprawnosc: "efektywnosc", tMin: "efektywnosc", tZasMax: "efektywnosc", czynnik: "efektywnosc",
  glosnosc: "halas", glosnoscWew: "halas", halas: "halas",
  wymiary: "wymiary", szerokosc: "wymiary", wysokosc: "wymiary", glebokosc: "wymiary", waga: "wymiary", masa: "wymiary",
  fgaz: "montaz", odleglosci: "montaz", bufor: "montaz", buforL: "montaz", przylacze: "montaz", lps: "montaz",
  zasobnik: "obsluga", czasPracy: "obsluga", podajnik: "obsluga", paliwo: "obsluga", typ: "obsluga",
};

export const grupaAtrybutu = (klucz: string) => GRUPA_ATRYBUTU[klucz] ?? "inne";

const TYTULY: Record<string, string> = {
  ceny: "Ceny",
  moc: "Moc",
  efektywnosc: "Efektywność",
  halas: "Hałas",
  wymiary: "Wymiary i masa",
  dotacja: "Dotacja",
  obsluga: "Paliwo i obsługa",
  montaz: "Montaż",
  komin: "Komin i kotłownia (wymagania producenta)",
  gwarancja: "Gwarancja i dokumenty",
  inne: "Inne parametry",
};

export const KOLEJNOSC_GRUP = ["ceny", "moc", "efektywnosc", "halas", "wymiary", "dotacja", "obsluga", "montaz", "komin", "gwarancja", "inne"] as const;

const ETYKIETY_POZIOMU: Record<string, string> = { musi: "wymagane", powinno: "zalecane", nie_dotyczy: "nie dotyczy", do_weryfikacji: DO_WERYFIKACJI };

export interface DaneDoPorownania {
  produkty: Produkt[];
  atrybuty: DefinicjaAtrybutu[];
  /** slug → podsumowanie aktualnych ofert sklepów (null/brak = brak ofert). */
  oferty?: Record<string, OfertyModelu | null | undefined>;
  /** slug → „z montażem od” dla regionu klienta; undefined = klient nie podał kodu. */
  zMontazem?: Record<string, number | null>;
}

/** Wiersze porównania pogrupowane. Puste grupy są pomijane (oprócz „Wymiary”, które jawnie mówią „do weryfikacji”). */
export function zbudujPorownanie({ produkty, atrybuty, oferty = {}, zMontazem }: DaneDoPorownania): GrupaPorownania[] {
  const grupy = new Map<string, GrupaPorownania>(KOLEJNOSC_GRUP.map((k) => [k, { klucz: k, tytul: TYTULY[k], wiersze: [] }]));
  const dodaj = (g: string, w: WierszPorownania) => grupy.get(g)!.wiersze.push(w);
  const of = (p: Produkt) => oferty[p.slug] ?? null;

  // Ceny
  dodaj("ceny", wiersz("cenaSklep", "W sklepach od", produkty.map((p) => (of(p) ? `${kwota(of(p)!.od)}${of(p)!.demo ? " (demo)" : ""}` : "brak aktualnych ofert")), produkty.map((p) => of(p)?.od ?? null), "mniej_lepiej", "Najniższa aktualna cena brutto w sklepach partnerskich."));
  dodaj("ceny", wiersz("liczbaSklepow", "Liczba sklepów z ofertą", produkty.map((p) => (of(p) ? String(of(p)!.liczba) : "0"))));
  dodaj("ceny", wiersz("dataCeny", "Cena sklepów z dnia", produkty.map((p) => (of(p)?.aktualizacja ? dataPL(of(p)!.aktualizacja!) : DO_WERYFIKACJI))));
  dodaj("ceny", wiersz("cena", "Cena orientacyjna urządzenia", produkty.map((p) => (p.cenaBrutto != null ? `${kwota(p.cenaBrutto)}${p.demo ? " (demo)" : ""}` : DO_WERYFIKACJI)), produkty.map((p) => p.cenaBrutto), "mniej_lepiej", "Cena brutto samego urządzenia, bez montażu i osprzętu."));
  if (zMontazem) {
    dodaj("ceny", wiersz("zMontazem", "Z montażem od", produkty.map((p) => (zMontazem[p.slug] != null ? kwota(zMontazem[p.slug]) : "wycena po kontakcie")), produkty.map((p) => zMontazem[p.slug] ?? null), "mniej_lepiej", "Orientacyjny zestaw z montażem wg cennika regionu, bez dotacji."));
  }

  // Moc
  dodaj("moc", wiersz("moc", "Moc znamionowa", produkty.map((p) => (p.mocKw != null ? kw(p.mocKw) : DO_WERYFIKACJI))));
  dodaj("moc", wiersz("zakresMocy", "Zakres modulacji mocy", produkty.map((p) => (p.zakresMocy ? `${p.zakresMocy[0].toLocaleString("pl-PL")}–${p.zakresMocy[1].toLocaleString("pl-PL")} kW` : DO_WERYFIKACJI))));
  dodaj("moc", wiersz("3fazy", "Wymaga zasilania 3-fazowego", produkty.map((p) => tnNaTekst(p.wymaga3Faz))));
  dodaj("moc", wiersz("klasa", "Klasa cenowa", produkty.map((p) => (p.klasa ? etykietaKlasy[p.klasa] : DO_WERYFIKACJI))));

  // Atrybuty kategorii (z definicji – tylko to, co kategoria w ogóle opisuje)
  for (const a of atrybuty) {
    const wart = produkty.map((p) => p.atrybuty[a.klucz] ?? null);
    const liczby = wart.every((v) => v == null || typeof v === "number") ? wart.map(liczbaAtr) : undefined;
    dodaj(grupaAtrybutu(a.klucz), wiersz(`atr-${a.klucz}`, a.jednostka ? `${a.etykieta} (${a.jednostka})` : a.etykieta, wart.map((v) => tekstAtrybutu(v)), liczby, liczby ? a.kierunek : undefined));
  }
  if (!grupy.get("wymiary")!.wiersze.length) {
    dodaj("wymiary", wiersz("wymiary", "Wymiary i masa", produkty.map(() => DO_WERYFIKACJI)));
    grupy.get("wymiary")!.uwaga = "Wymiarów nie mamy jeszcze w bazie – sprawdź kartę techniczną producenta.";
  }

  // Dotacja
  dodaj("dotacja", wiersz("zum", "Lista ZUM (warunek dotacji Czyste Powietrze)", produkty.map((p) => tnNaTekst(p.listaZum))));
  dodaj("dotacja", wiersz("ekoprojekt", "Ekoprojekt", produkty.map((p) => tnNaTekst(p.ekoprojekt))));
  grupy.get("dotacja")!.uwaga = "Kwota dotacji zależy od dochodu i zakresu prac, nie od modelu – policz ją w kalkulatorze dotacji.";

  // Komin – tylko gdy któryś model ma wymagania inne niż „nie dotyczy”
  const klucze = [...new Map(produkty.flatMap((p) => p.wymogiKominowe.map((w) => [w.klucz, w.etykieta] as const))).entries()];
  if (produkty.some((p) => p.wymogiKominowe.some((w) => w.poziom !== "nie_dotyczy"))) {
    for (const [klucz, etykieta] of klucze) {
      dodaj("komin", wiersz(`komin-${klucz}`, etykieta, produkty.map((p) => {
        const w = p.wymogiKominowe.find((x) => x.klucz === klucz);
        if (!w || (w.wartosc == null && w.poziom === "do_weryfikacji")) return DO_WERYFIKACJI;
        if (w.poziom === "nie_dotyczy") return "nie dotyczy";
        return `${w.wartosc ?? DO_WERYFIKACJI} (${ETYKIETY_POZIOMU[w.poziom]})`;
      })));
    }
  }

  // Gwarancja i dokumenty
  dodaj("gwarancja", wiersz("gwarancja", "Gwarancja", produkty.map((p) => (p.gwarancjaLata != null ? lata(p.gwarancjaLata) : DO_WERYFIKACJI)), produkty.map((p) => p.gwarancjaLata), "wiecej_lepiej"));
  dodaj("gwarancja", wiersz("dokumenty", "Dokumenty producenta", produkty.map((p) => (p.dokumenty.length ? p.dokumenty.map((d) => d.rodzaj).join(", ") : DO_WERYFIKACJI))));
  dodaj("gwarancja", wiersz("status", "Status danych", produkty.map((p) => (p.status === "zweryfikowane" ? "zweryfikowane" : DO_WERYFIKACJI))));

  return KOLEJNOSC_GRUP.map((k) => grupy.get(k)!).filter((g) => g.wiersze.length > 0);
}

// ───────── filtry i sortowanie listy kategorii ─────────

/** Miara efektywności z karty producenta: SCOP przy 55°C (pompy) albo sprawność % (kotły). */
export function miaraEfektywnosci(p: Produkt): { wartosc: number; etykieta: string } | null {
  const scop = liczbaAtr(p.atrybuty.scop55);
  if (scop != null) return { wartosc: scop, etykieta: `SCOP 55°C ${scop.toLocaleString("pl-PL")}` };
  const spr = liczbaAtr(p.atrybuty.sprawnosc);
  if (spr != null) return { wartosc: spr, etykieta: `sprawność ${spr.toLocaleString("pl-PL")}%` };
  return null;
}

export const glosnosc = (p: Produkt): number | null => liczbaAtr(p.atrybuty.glosnosc);
export const czynnik = (p: Produkt): string | null => (typeof p.atrybuty.czynnik === "string" && p.atrybuty.czynnik.trim() ? p.atrybuty.czynnik.trim() : null);

export interface FiltryListy {
  mocMin?: number | null;
  mocMax?: number | null;
  cenaMax?: number | null;
  klasa?: string;
  producent?: string;
  zum?: boolean;
  czynnik?: string;
  efektywnoscMin?: number | null;
  glosnoscMax?: number | null;
  bez3f?: boolean;
  bezBufora?: boolean;
  bezWkladu?: boolean;
}

/** Jakie filtry mają sens w tej kategorii – tylko parametry obecne w danych. */
export interface DostepneFiltry {
  producenci: string[];
  klasy: string[];
  czynniki: string[];
  /** „SCOP 55°C” albo „sprawność” – zależnie od danych; null = brak danych w kategorii. */
  efektywnosc: { etykieta: string; jednostka: string; krok: number } | null;
  glosnosc: boolean;
  cena: boolean;
  moc: boolean;
  zum: boolean;
  trzyFazy: boolean;
  bufor: boolean;
  wklad: boolean;
}

export const wymagaBufora = (p: Produkt): boolean => p.atrybuty.bufor === "tak" || p.atrybuty.bufor === true;
export const wymagaWkladu = (p: Produkt): boolean => p.wymogiKominowe.some((w) => w.klucz === "wklad" && w.poziom === "musi");

export function dostepneFiltry(produkty: Produkt[]): DostepneFiltry {
  const unikalne = (x: (string | null)[]) => [...new Set(x.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "pl"));
  const maScop = produkty.some((p) => liczbaAtr(p.atrybuty.scop55) != null);
  const maSpr = produkty.some((p) => liczbaAtr(p.atrybuty.sprawnosc) != null);
  return {
    producenci: unikalne(produkty.map((p) => p.producent)),
    klasy: (["budzet", "srednia", "premium"] as const).filter((k) => produkty.some((p) => p.klasa === k)),
    czynniki: unikalne(produkty.map(czynnik)),
    efektywnosc: maScop ? { etykieta: "SCOP przy 55°C od", jednostka: "", krok: 0.1 } : maSpr ? { etykieta: "Sprawność od", jednostka: "%", krok: 1 } : null,
    glosnosc: produkty.some((p) => glosnosc(p) != null),
    cena: produkty.some((p) => p.cenaBrutto != null),
    moc: produkty.some((p) => p.mocKw != null),
    zum: produkty.some((p) => p.listaZum !== "nieznane"),
    trzyFazy: produkty.some((p) => p.wymaga3Faz !== "nieznane"),
    bufor: produkty.some((p) => p.atrybuty.bufor != null),
    wklad: produkty.some((p) => p.wymogiKominowe.some((w) => w.klucz === "wklad" && w.poziom !== "do_weryfikacji")),
  };
}

/**
 * Filtrowanie. Gdy klient zawęża po parametrze, a model nie ma tej wartości w danych – model znika z listy,
 * ale liczymy go osobno („ukryto N bez danych”), żeby nie udawać, że spełnia warunek.
 */
export function filtruj(produkty: Produkt[], f: FiltryListy): { lista: Produkt[]; bezDanych: number } {
  let bezDanych = 0;
  const lista = produkty.filter((p) => {
    if (f.klasa && p.klasa !== f.klasa) return false;
    if (f.producent && p.producent !== f.producent) return false;
    if (f.zum && p.listaZum !== "tak") return false;
    if (f.bez3f && p.wymaga3Faz === "tak") return false;
    if (f.bezBufora && wymagaBufora(p)) return false;
    if (f.bezWkladu && wymagaWkladu(p)) return false;
    const brak =
      ((f.mocMin != null || f.mocMax != null) && p.mocKw == null) ||
      (f.cenaMax != null && p.cenaBrutto == null) ||
      (!!f.czynnik && czynnik(p) == null) ||
      (f.efektywnoscMin != null && miaraEfektywnosci(p) == null) ||
      (f.glosnoscMax != null && glosnosc(p) == null);
    if (brak) { bezDanych++; return false; }
    if (f.mocMin != null && p.mocKw! < f.mocMin) return false;
    if (f.mocMax != null && p.mocKw! > f.mocMax) return false;
    if (f.cenaMax != null && p.cenaBrutto! > f.cenaMax) return false;
    if (f.czynnik && czynnik(p) !== f.czynnik) return false;
    if (f.efektywnoscMin != null && miaraEfektywnosci(p)!.wartosc < f.efektywnoscMin) return false;
    if (f.glosnoscMax != null && glosnosc(p)! > f.glosnoscMax) return false;
    return true;
  });
  return { lista, bezDanych };
}

export const SORTOWANIA = [
  { klucz: "dopasowanie", etykieta: "Dopasowanie do mocy domu" },
  { klucz: "cena", etykieta: "Cena urządzenia: od najniższej" },
  { klucz: "cenaSklep", etykieta: "Cena w sklepach: od najniższej" },
  { klucz: "oferty", etykieta: "Najwięcej ofert w sklepach" },
  { klucz: "efektywnosc", etykieta: "Efektywność (SCOP / sprawność)" },
  { klucz: "glosnosc", etykieta: "Najcichsze" },
  { klucz: "gwarancja", etykieta: "Najdłuższa gwarancja" },
  { klucz: "moc", etykieta: "Moc: od najmniejszej" },
] as const;
export type Sortowanie = (typeof SORTOWANIA)[number]["klucz"];
export const sortowanieZParametru = (v: string | null | undefined): Sortowanie =>
  (SORTOWANIA.some((s) => s.klucz === v) ? v : "dopasowanie") as Sortowanie;

/** Porównanie z wartościami brakującymi zawsze na końcu. */
export function porownajLiczby(a: number | null, b: number | null, malejaco: boolean): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return malejaco ? b - a : a - b;
}

/**
 * Sortowanie wg jawnego kryterium. Remisy: model po nazwie (stabilnie). Nie ma tu żadnej wagi „partnera”.
 * Dopasowanie: najbliższa moc nie mniejsza niż zapotrzebowanie, potem mniejsze moce, bez mocy na końcu.
 */
export function sortuj(produkty: Produkt[], sort: Sortowanie, o: { moc?: number | null; oferty?: Record<string, OfertyModelu | null | undefined> } = {}): Produkt[] {
  const of = o.oferty ?? {};
  const klucz = (p: Produkt): number | null => {
    switch (sort) {
      case "cena": return p.cenaBrutto;
      case "cenaSklep": return of[p.slug]?.od ?? null;
      case "oferty": return of[p.slug]?.liczba ?? null;
      case "efektywnosc": return miaraEfektywnosci(p)?.wartosc ?? null;
      case "glosnosc": return glosnosc(p);
      case "gwarancja": return p.gwarancjaLata;
      case "moc": return p.mocKw;
      default: {
        const moc = o.moc;
        if (moc == null) return p.mocKw;
        return p.mocKw == null ? null : p.mocKw >= moc ? p.mocKw - moc : 1000 + (moc - p.mocKw);
      }
    }
  };
  const malejaco = sort === "oferty" || sort === "efektywnosc" || sort === "gwarancja";
  return [...produkty].sort((a, b) => porownajLiczby(klucz(a), klucz(b), malejaco) || `${a.producent} ${a.model}`.localeCompare(`${b.producent} ${b.model}`, "pl"));
}

// ───────── rankingi z jawnym kryterium ─────────

export interface KryteriumRankingu { klucz: "efektywnosc" | "glosnosc" | "oferty"; tytul: string; opis: string }
export const KRYTERIA_RANKINGU: KryteriumRankingu[] = [
  { klucz: "efektywnosc", tytul: "Najwyższa efektywność", opis: "SCOP przy 55°C (pompy ciepła) albo sprawność (kotły) z karty technicznej producenta. Tylko modele z tą wartością w danych." },
  { klucz: "glosnosc", tytul: "Najcichsze", opis: "Deklarowana głośność jednostki w dB(A) z karty producenta, od najniższej. Tylko modele z tą wartością w danych." },
  { klucz: "oferty", tytul: "Najwięcej ofert w sklepach", opis: "Liczba sklepów z aktualną ofertą (potwierdzoną w oknie ważności). Nie mówi nic o jakości – tylko o dostępności." },
];

/** Ranking: tylko modele ze znaną wartością kryterium, maks. `ile`. */
export function ranking(produkty: Produkt[], k: KryteriumRankingu["klucz"], oferty: Record<string, OfertyModelu | null | undefined> = {}, ile = 3): { p: Produkt; wartosc: string }[] {
  const znane = produkty.filter((p) => (k === "efektywnosc" ? miaraEfektywnosci(p) != null : k === "glosnosc" ? glosnosc(p) != null : (oferty[p.slug]?.liczba ?? 0) > 0));
  return sortuj(znane, k, { oferty }).slice(0, ile).map((p) => ({
    p,
    wartosc: k === "efektywnosc" ? miaraEfektywnosci(p)!.etykieta : k === "glosnosc" ? `${glosnosc(p)!.toLocaleString("pl-PL")} dB(A)` : `${oferty[p.slug]!.liczba} ${oferty[p.slug]!.liczba === 1 ? "sklep" : oferty[p.slug]!.liczba < 5 ? "sklepy" : "sklepów"}`,
  }));
}

/** „Porównaj z…”: modele tej samej kategorii, najbliższe mocą (bez mocy – na końcu), maks. `ile`. */
export function podobneModele(p: Produkt, wszystkie: Produkt[], ile = 3): Produkt[] {
  const inne = wszystkie.filter((x) => x.kategoria === p.kategoria && x.slug !== p.slug);
  const odl = (x: Produkt) => (p.mocKw == null || x.mocKw == null ? null : Math.abs(x.mocKw - p.mocKw));
  // Najpierw modele z parametrami (porównanie ma sens), potem bez.
  return [...inne].sort((a, b) => porownajLiczby(odl(a), odl(b), false) || Number(b.cenaBrutto != null) - Number(a.cenaBrutto != null) || a.model.localeCompare(b.model, "pl")).slice(0, ile);
}
