import { osprzet as osprzetDemo, produktyKategorii as produktyDemo } from "@/lib/demo/katalog";
import { dopasujSchemat, type ElementSchematu, type RegulaSchematu } from "@/lib/silnik/schematy";
import type { Ogrzewanie } from "@/lib/dobor";
import { wybierzStawke, type WierszStawki } from "@/lib/cenniki/wybor";
import { nazwaPracy, type KluczPracy } from "@/lib/cenniki/pozycje";
import { szacunekDotacji, type Gospodarstwo, type RegulaDotacjiWiersz, type SzacunekDotacji } from "@/lib/dotacje/reguly";
import type { Klasa, Osprzet, Produkt } from "@/lib/typy";

export { regulaDla } from "@/lib/silnik/schematy";

export type StanKomina = "brak" | "bez_wkladu" | "z_wkladem" | "nie_wiem";

export interface PozycjaBom { nazwa: string; ilosc: number; jednostka: string; cena: number | null; rodzaj: "urzadzenie" | "osprzet" | "komin" | "montaz"; uwaga?: string; demo: boolean; /** slug produktu w bazie – do zamówienia w hurtowni */ slug?: string }

export interface Zestaw {
  klasa: Klasa;
  produkt: Produkt;
  schemat: RegulaSchematu | null;
  bom: PozycjaBom[];
  /** Elementy „powinno” (zalecane przez producenta) – opcja do zaznaczenia, poza sumą. */
  zalecenia: PozycjaBom[];
  doWeryfikacji: string[];
  /** Wymagania kominowe „musi”, które instalator sprawdzi na miejscu (ciąg, przekrój, wentylacja itp.). */
  kominDoSprawdzenia: string[];
  /** false = brak zatwierdzonego schematu albo niezgodność (np. brak komina) – bez automatycznego zestawu, suma null. */
  kompletny: boolean;
  suma: number | null;
  /** Kwota szacunku dotacji albo null (wtedy powód w szacunekDotacji). */
  dotacja: number | null;
  szacunekDotacji: SzacunekDotacji;
  cennikMontazu: string;
  /** Wybrano urządzenie niedozwolone w regionie, bo brak dozwolonego (tylko z filtrem przepisów). */
  niedozwolonyWRegionie: boolean;
}

const klasy: Klasa[] = ["budzet", "srednia", "premium"];

const pracaMontazu = (kat: string): KluczPracy =>
  kat.startsWith("pompa") ? "montaz_pc" : kat === "kociol-gazowy" ? "montaz_gaz" : "montaz_kociol";

/** Źródło urządzeń i osprzętu dla zestawu: katalog z bazy (pobierzKatalog) albo – domyślnie, w testach – pokazowy z kodu. */
export interface KatalogZestawu { produktyKategorii(kat: string): Produkt[]; osprzet: Osprzet[] }
const katalogDemo: KatalogZestawu = { produktyKategorii: produktyDemo, osprzet: osprzetDemo };

/**
 * Ceny sprzedaży brutto z bazy (cenaProduktu – sekcja 6) po slugu. Wpis z null = produkt jest w bazie, ale bez ceny
 * („wycena po kontakcie”). Brak wpisu = ceny z katalogu. Brak mapy = tylko katalog (katalog z bazy ma już ceny z sekcji 6).
 */
export type CenyBazy = Map<string, { brutto: number | null; demo: boolean }>;

/** Produkt z ceną z bazy (gdy jest). */
export function zCena<T extends { slug: string; cenaBrutto: number | null; demo: boolean }>(p: T, ceny?: CenyBazy): T {
  const c = ceny?.get(p.slug);
  return c ? { ...p, cenaBrutto: c.brutto, demo: p.demo || c.demo } : p;
}

/** Filtr przepisów antysmogowych: czy urządzenie jest dozwolone w regionie klienta. */
export type DozwolonyWRegionie = (p: Produkt) => boolean;

/**
 * Wybór urządzenia: najmniejsza moc ≥ zapotrzebowanie, w danej klasie.
 * Z filtrem regionu: najpierw urządzenia dozwolone; niedozwolone tylko, gdy w klasie nie ma żadnego dozwolonego
 * (zbudujZestaw dodaje wtedy ostrzeżenie).
 */
export function wybierzUrzadzenie(kat: string, mocKw: number, klasa: Klasa, dozwolony?: DozwolonyWRegionie, katalog: KatalogZestawu = katalogDemo, ceny?: CenyBazy): Produkt | null {
  const kand = katalog.produktyKategorii(kat).map((p) => zCena(p, ceny)).filter((p) => p.mocKw != null && p.cenaBrutto != null && p.mocKw >= mocKw);
  const wKlasie = kand.filter((p) => p.klasa === klasa).sort((a, b) => a.mocKw! - b.mocKw!);
  return (dozwolony ? wKlasie.find(dozwolony) : undefined) ?? wKlasie[0] ?? null;
}

/** Wymagania kominowe, które przekładają się na element w BOM (klucz wymogu → osprzęt i ewentualna praca). */
export const ELEMENTY_KOMINOWE: Record<string, { osprzet: string; praca?: KluczPracy }> = {
  wklad: { osprzet: "wklad-kominowy", praca: "wklad" },
  miarkownik: { osprzet: "miarkownik" },
};

/** Wymagana pojemność elementu [l]: ze schematu, z karty urządzenia (bufor) i z doboru C.W.U. (zasobnik) – największa. */
export function wymaganaPojemnosc(el: ElementSchematu, p: Produkt, cwuZasobnikL?: number | null): number | null {
  const kandydaci = [el.pojemnoscL];
  if (el.rodzaj === "bufor" && typeof p.atrybuty.buforL === "number") kandydaci.push(p.atrybuty.buforL);
  if (el.rodzaj === "zasobnik") kandydaci.push(cwuZasobnikL ?? null);
  const liczby = kandydaci.filter((x): x is number => typeof x === "number" && x > 0);
  return liczby.length ? Math.max(...liczby) : null;
}

/**
 * Osprzęt do elementu schematu: narzucony przez producenta (slug) albo w klasie zestawu.
 * Przy wymaganej pojemności – najmniejszy spełniający (najpierw w klasie). Brak = null (do weryfikacji).
 */
export function dobierzOsprzet(el: ElementSchematu, klasa: Klasa, wymagana: number | null, lista: Osprzet[] = osprzetDemo): Osprzet | null {
  if (el.osprzet) return lista.find((x) => x.slug === el.osprzet) ?? null;
  const rodzaj = lista.filter((x) => x.rodzaj === el.rodzaj);
  if (wymagana != null) {
    const ok = rodzaj.filter((x) => x.pojemnoscL != null && x.pojemnoscL >= wymagana).sort((a, b) => a.pojemnoscL! - b.pojemnoscL!);
    const najmniejsza = ok[0]?.pojemnoscL;
    return ok.find((x) => x.pojemnoscL === najmniejsza && x.klasa === klasa) ?? ok[0] ?? null;
  }
  return rodzaj.find((x) => x.klasa === klasa) ?? rodzaj[0] ?? null;
}

/**
 * Sprawdzenie osprzętu narzuconego slugiem w schemacie: zgodny rodzaj i wymagana pojemność.
 * Zwraca opis niezgodności (do weryfikacji) albo null. Nieznana pojemność przy wymaganej = niezgodność (brak danych).
 */
export function niezgodnoscNarzuconego(el: ElementSchematu, o: Osprzet, wymagana: number | null): string | null {
  if (!el.osprzet) return null;
  if (o.rodzaj !== el.rodzaj) return `Element narzucony w schemacie (${o.nazwa}) nie pasuje do rodzaju „${el.opis}” – do weryfikacji.`;
  if (wymagana != null && (o.pojemnoscL == null || o.pojemnoscL < wymagana)) {
    return `Element narzucony w schemacie (${o.nazwa}) ma ${o.pojemnoscL == null ? "nieznaną pojemność" : `pojemność ${o.pojemnoscL} l`}, a wymagane min. ${wymagana} l – do weryfikacji.`;
  }
  return null;
}

/**
 * Dane doboru zapisane z zapytaniem (kolumny daneDomu i wynikDoboru) → te same argumenty zestawu, których użył klient:
 * rodzaj ogrzewania i pojemność zasobnika C.W.U. Brak/niepoprawne dane = nieznane („do weryfikacji”), nic nie zgadujemy.
 */
export function daneZestawuZZapytania(daneDomu: unknown, wynikDoboru: unknown): { ogrzewanie?: Ogrzewanie; cwuZasobnikL: number | null } {
  const obiekt = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
  const og = obiekt(daneDomu).ogrzewanie;
  const ogrzewanie = (["grzejniki", "podlogowka", "mieszane", "nie_wiem"] as const).find((o) => o === og);
  const zas = obiekt(obiekt(wynikDoboru).cwu).zasobnikL;
  return { ogrzewanie, cwuZasobnikL: typeof zas === "number" && Number.isFinite(zas) && zas > 0 ? zas : null };
}

export const OSTRZEZENIE_NIEDOZWOLONY =
  "Urządzenie niedozwolone w Twoim regionie (przepisy antysmogowe) – w tej wersji nie mamy dozwolonego odpowiednika. Pokazujemy je tylko informacyjnie.";

export function zbudujZestaw(args: {
  kategoria: string; mocKw: number; klasa: Klasa; woj: string; powiat: string; komin: StanKomina;
  instalatorId?: string | null; nazwaInstalatora?: string;
  /** Wiersze cenników prac (z bazy: stawkiDoWyceny); pusta lista = „wycena po kontakcie”. */
  stawki: WierszStawki[];
  /** Reguła dotacji obowiązująca w dniu wyceny (z bazy: regulaDotacjiNaDzien); brak = „do weryfikacji”. */
  regulaDotacji?: RegulaDotacjiWiersz | null;
  /** Dzień wyceny (domyślnie dziś). */
  data?: Date;
  /** Dochód na osobę i rodzaj gospodarstwa (opcjonalnie, podane przez klienta) – do ustalenia poziomu dotacji. */
  dochodNaOsobe?: number | null;
  gospodarstwo?: Gospodarstwo | null;
  /** Przepisy antysmogowe regionu: preferujemy urządzenia dozwolone (brak filtra = bez sprawdzania). */
  dozwolony?: DozwolonyWRegionie;
  /** Schematy producentów (z bazy: schematyDoDoboru) – używane są tylko zatwierdzone. */
  schematy: RegulaSchematu[];
  /** Rodzaj ogrzewania z doboru (warunki schematu); brak = nieznany, warunki do potwierdzenia przez instalatora. */
  ogrzewanie?: Ogrzewanie;
  /** Pojemność zasobnika C.W.U. z doboru [l]; null/brak = do weryfikacji. */
  cwuZasobnikL?: number | null;
  /** Katalog urządzeń i osprzętu (z bazy); brak = pokazowy z kodu. */
  katalog?: KatalogZestawu;
  /** Dodatkowe ceny z bazy (cenyPubliczne) nadpisujące ceny katalogu; brak = ceny z katalogu. */
  ceny?: CenyBazy;
}): Zestaw | null {
  const katalog = args.katalog ?? katalogDemo;
  const stawka = (pozycja: KluczPracy) =>
    wybierzStawke(args.stawki, { pozycja, woj: args.woj, powiat: args.powiat, instalatorId: args.instalatorId, nazwaInstalatora: args.nazwaInstalatora });
  const produkt = wybierzUrzadzenie(args.kategoria, args.mocKw, args.klasa, args.dozwolony, katalog, args.ceny);
  if (!produkt) return null;
  const dop = dopasujSchemat(produkt, args.schematy, { ogrzewanie: args.ogrzewanie });
  const schemat = dop.schemat;
  const niedozwolonyWRegionie = args.dozwolony ? !args.dozwolony(produkt) : false;
  const doWeryfikacji: string[] = niedozwolonyWRegionie ? [OSTRZEZENIE_NIEDOZWOLONY] : [];
  const bom: PozycjaBom[] = [{ nazwa: `${produkt.producent} ${produkt.model}`, ilosc: 1, jednostka: "szt.", cena: produkt.cenaBrutto, rodzaj: "urzadzenie", demo: produkt.demo, slug: produkt.slug }];
  const zalecenia: PozycjaBom[] = [];
  const kominDoSprawdzenia: string[] = [];
  let kompletny = true;

  if (!schemat) {
    doWeryfikacji.push(dop.powod!);
    kompletny = false;
  } else {
    doWeryfikacji.push(...dop.uwagi);
    for (const el of schemat.elementy) {
      const wymagana = wymaganaPojemnosc(el, produkt, args.cwuZasobnikL);
      const o0 = dobierzOsprzet(el, args.klasa, wymagana, katalog.osprzet);
      const o = o0 && zCena(o0, args.ceny);
      if (!o) {
        doWeryfikacji.push(`Brak w bazie elementu: ${el.opis}${wymagana ? ` (min. ${wymagana} l)` : ""}.`);
        kompletny = false;
        continue;
      }
      const niezgodnosc = niezgodnoscNarzuconego(el, o, wymagana);
      if (niezgodnosc) {
        doWeryfikacji.push(niezgodnosc);
        kompletny = false;
        continue;
      }
      const uwagi = [`wg schematu: ${el.opis}`];
      if (el.rodzaj === "zasobnik" && wymagana == null) uwagi.push("pojemność do weryfikacji (brak danych C.W.U.)");
      bom.push({ nazwa: o.nazwa, ilosc: el.ilosc, jednostka: o.jednostka, cena: o.cenaBrutto, rodzaj: "osprzet", uwaga: uwagi.join("; "), demo: o.demo, slug: o.slug });
    }
  }

  // Komin (sekcja 5a): „musi” → do BOM automatycznie, „powinno” → zalecenie (opcja), brak danych → do weryfikacji.
  const maMusi = produkt.wymogiKominowe.some((x) => x.poziom === "musi");
  for (const w of produkt.wymogiKominowe) {
    const e = ELEMENTY_KOMINOWE[w.klucz];
    if (e && w.poziom !== "nie_dotyczy" && w.poziom !== "do_weryfikacji") {
      if (w.klucz === "wklad" && args.komin === "z_wkladem") {
        if (w.poziom === "musi") kominDoSprawdzenia.push(`${w.etykieta}: ${w.wartosc ?? "wymagany"} – instalator sprawdzi, czy istniejący wkład spełnia wymagania producenta.`);
        continue;
      }
      const o0 = katalog.osprzet.find((x) => x.slug === e.osprzet);
      const o = o0 && zCena(o0, args.ceny);
      if (!o) { doWeryfikacji.push(`Brak w bazie elementu kominowego: ${w.etykieta.toLowerCase()}.`); kompletny = false; continue; }
      const poz: PozycjaBom = { nazwa: o.nazwa, ilosc: 1, jednostka: o.jednostka, cena: o.cenaBrutto, rodzaj: "komin", uwaga: w.poziom === "musi" ? "wymagany przez producenta" : "zalecany przez producenta", demo: o.demo, slug: o.slug };
      if (w.poziom === "musi") {
        bom.push(poz);
        if (e.praca) {
          const m = stawka(e.praca);
          bom.push({ nazwa: nazwaPracy(e.praca), ilosc: 1, jednostka: "kpl.", cena: m.kwota, rodzaj: "montaz", demo: m.demo });
        }
      } else {
        zalecenia.push(poz);
      }
      continue;
    }
    if (w.poziom === "musi") kominDoSprawdzenia.push(`${w.etykieta}${w.wartosc ? `: ${w.wartosc}` : ""} – instalator sprawdzi na miejscu.`);
    if (w.poziom === "do_weryfikacji" && maMusi) {
      doWeryfikacji.push(`Komin: ${w.etykieta.toLowerCase()} – do weryfikacji instalatora.`);
    }
  }
  if (maMusi && args.komin === "nie_wiem") {
    doWeryfikacji.push("Stan komina nieznany – instalator sprawdzi go na podstawie zdjęć lub oględzin.");
  }
  if (maMusi && args.komin === "brak") {
    doWeryfikacji.push("Brak komina, a producent go wymaga – komin wyceni instalator po oględzinach.");
    kompletny = false;
  }

  const zrodlaCen = new Set<string>();
  for (const k of ["demontaz", pracaMontazu(args.kategoria), "przylaczenie", "uruchomienie"] as KluczPracy[]) {
    const s = stawka(k);
    zrodlaCen.add(s.czyj);
    bom.push({ nazwa: nazwaPracy(k), ilosc: 1, jednostka: "kpl.", cena: s.kwota, rodzaj: "montaz", demo: s.demo });
  }

  const cennikMontazu = [...zrodlaCen].join("; ");
  // Bez kompletnego zestawu (brak schematu, brak elementu, brak komina) suma byłaby zaniżona → „wycena po kontakcie”.
  const suma = !kompletny || bom.some((b) => b.cena == null) ? null : bom.reduce((a, b) => a + (b.cena ?? 0) * b.ilosc, 0);
  // Zestaw zawsze obejmuje montaż. Bez dochodu nie znamy poziomu dofinansowania → „do weryfikacji”.
  const sd = szacunekDotacji(args.regulaDotacji ?? null, {
    kategoria: produkt.kategoria, data: args.data ?? new Date(), zMontazem: true, listaZum: produkt.listaZum, koszt: suma,
    dochodNaOsobe: args.dochodNaOsobe, gospodarstwo: args.gospodarstwo,
  });
  return { klasa: args.klasa, produkt, schemat, bom, zalecenia, doWeryfikacji, kominDoSprawdzenia, kompletny, suma, dotacja: sd.kwota, szacunekDotacji: sd, cennikMontazu, niedozwolonyWRegionie };
}

export function trzyWersje(args: Omit<Parameters<typeof zbudujZestaw>[0], "klasa">) {
  return klasy.map((klasa) => ({ klasa, zestaw: zbudujZestaw({ ...args, klasa }) }));
}

/** „Od X zł” – najniższa osiągalna cena zestawu dla regionu (null, gdy brak cennika). */
export function zMontazemOd(p: Produkt, woj: string, powiat: string, stawki: WierszStawki[], schematy: RegulaSchematu[], katalog?: KatalogZestawu, ceny?: CenyBazy): number | null {
  if (zCena(p, ceny).cenaBrutto == null || p.mocKw == null || p.klasa == null) return null;
  const z = zbudujZestaw({ kategoria: p.kategoria, mocKw: p.mocKw, klasa: p.klasa, woj, powiat, komin: "z_wkladem", stawki, schematy, katalog, ceny });
  return z && z.produkt.slug === p.slug ? z.suma : null;
}

export const etykietaKlasy: Record<Klasa, string> = { budzet: "Budżet", srednia: "Średnia", premium: "Premium" };
