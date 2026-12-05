import { osprzet, produktyKategorii, regulySchematow, type RegulaSchematu } from "@/lib/demo/katalog";
import { wybierzStawke, type WierszStawki } from "@/lib/cenniki/wybor";
import { nazwaPracy, type KluczPracy } from "@/lib/cenniki/pozycje";
import { szacunekDotacji, type Gospodarstwo, type RegulaDotacjiWiersz, type SzacunekDotacji } from "@/lib/dotacje/reguly";
import type { Klasa, Produkt } from "@/lib/typy";

export type StanKomina = "brak" | "bez_wkladu" | "z_wkladem" | "nie_wiem";

export interface PozycjaBom { nazwa: string; ilosc: number; jednostka: string; cena: number | null; rodzaj: "urzadzenie" | "osprzet" | "komin" | "montaz"; uwaga?: string; demo: boolean }

export interface Zestaw {
  klasa: Klasa;
  produkt: Produkt;
  schemat: RegulaSchematu | null;
  bom: PozycjaBom[];
  zalecenia: PozycjaBom[];
  doWeryfikacji: string[];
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

export function regulaDla(p: Produkt): RegulaSchematu | null {
  return regulySchematow.find((r) => r.zatwierdzony && r.producent === p.producent && r.kategorie.includes(p.kategoria)) ?? null;
}

/** Filtr przepisów antysmogowych: czy urządzenie jest dozwolone w regionie klienta. */
export type DozwolonyWRegionie = (p: Produkt) => boolean;

/**
 * Wybór urządzenia: najmniejsza moc ≥ zapotrzebowanie, w danej klasie.
 * Z filtrem regionu: najpierw urządzenia dozwolone; niedozwolone tylko, gdy w klasie nie ma żadnego dozwolonego
 * (zbudujZestaw dodaje wtedy ostrzeżenie).
 */
export function wybierzUrzadzenie(kat: string, mocKw: number, klasa: Klasa, dozwolony?: DozwolonyWRegionie): Produkt | null {
  const kand = produktyKategorii(kat).filter((p) => p.mocKw != null && p.cenaBrutto != null && p.mocKw >= mocKw);
  const wKlasie = kand.filter((p) => p.klasa === klasa).sort((a, b) => a.mocKw! - b.mocKw!);
  return (dozwolony ? wKlasie.find(dozwolony) : undefined) ?? wKlasie[0] ?? null;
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
}): Zestaw | null {
  const stawka = (pozycja: KluczPracy) =>
    wybierzStawke(args.stawki, { pozycja, woj: args.woj, powiat: args.powiat, instalatorId: args.instalatorId, nazwaInstalatora: args.nazwaInstalatora });
  const produkt = wybierzUrzadzenie(args.kategoria, args.mocKw, args.klasa, args.dozwolony);
  if (!produkt) return null;
  const schemat = regulaDla(produkt);
  const niedozwolonyWRegionie = args.dozwolony ? !args.dozwolony(produkt) : false;
  const doWeryfikacji: string[] = niedozwolonyWRegionie ? [OSTRZEZENIE_NIEDOZWOLONY] : [];
  const bom: PozycjaBom[] = [{ nazwa: `${produkt.producent} ${produkt.model}`, ilosc: 1, jednostka: "szt.", cena: produkt.cenaBrutto, rodzaj: "urzadzenie", demo: produkt.demo }];
  const zalecenia: PozycjaBom[] = [];

  if (!schemat) {
    doWeryfikacji.push("Brak zatwierdzonego schematu producenta – osprzęt dobierze instalator.");
  } else {
    for (const el of schemat.elementy) {
      const o = osprzet.find((x) => x.rodzaj === el.rodzaj && x.klasa === args.klasa) ?? osprzet.find((x) => x.rodzaj === el.rodzaj);
      if (!o) { doWeryfikacji.push(`Brak w bazie elementu: ${el.opis}`); continue; }
      const bufor = el.rodzaj === "bufor" && produkt.atrybuty.buforL ? osprzet.find((x) => x.slug === "bufor-1000") ?? o : o;
      bom.push({ nazwa: bufor.nazwa, ilosc: el.ilosc, jednostka: bufor.jednostka, cena: bufor.cenaBrutto, rodzaj: "osprzet", uwaga: `wg schematu: ${el.opis}`, demo: bufor.demo });
    }
  }

  // Komin (sekcja 5a): „musi” → do BOM automatycznie, „powinno” → zalecenie, brak danych → do weryfikacji.
  for (const w of produkt.wymogiKominowe) {
    if (w.poziom === "musi" && w.klucz === "wklad" && args.komin !== "z_wkladem") {
      const wk = osprzet.find((x) => x.slug === "wklad-kominowy")!;
      bom.push({ nazwa: wk.nazwa, ilosc: 1, jednostka: wk.jednostka, cena: wk.cenaBrutto, rodzaj: "komin", uwaga: "wymagany przez producenta", demo: true });
      const m = stawka("wklad");
      bom.push({ nazwa: nazwaPracy("wklad"), ilosc: 1, jednostka: "kpl.", cena: m.kwota, rodzaj: "montaz", demo: m.demo });
    }
    if (w.poziom === "powinno" && w.klucz === "miarkownik") {
      const mk = osprzet.find((x) => x.slug === "miarkownik")!;
      zalecenia.push({ nazwa: mk.nazwa, ilosc: 1, jednostka: mk.jednostka, cena: mk.cenaBrutto, rodzaj: "komin", uwaga: "zalecany przez producenta", demo: true });
    }
    if (w.poziom === "do_weryfikacji" && produkt.wymogiKominowe.some((x) => x.poziom === "musi")) {
      doWeryfikacji.push(`Komin: ${w.etykieta.toLowerCase()} – do weryfikacji instalatora.`);
    }
  }
  if (args.komin === "nie_wiem" && produkt.wymogiKominowe.some((x) => x.poziom === "musi")) {
    doWeryfikacji.push("Stan komina nieznany – instalator sprawdzi go na podstawie zdjęć lub oględzin.");
  }

  const zrodlaCen = new Set<string>();
  for (const k of ["demontaz", pracaMontazu(args.kategoria), "przylaczenie", "uruchomienie"] as KluczPracy[]) {
    const s = stawka(k);
    zrodlaCen.add(s.czyj);
    bom.push({ nazwa: nazwaPracy(k), ilosc: 1, jednostka: "kpl.", cena: s.kwota, rodzaj: "montaz", demo: s.demo });
  }

  const cennikMontazu = [...zrodlaCen].join("; ");
  const suma = bom.some((b) => b.cena == null) ? null : bom.reduce((a, b) => a + (b.cena ?? 0) * b.ilosc, 0);
  // Zestaw zawsze obejmuje montaż. Bez dochodu nie znamy poziomu dofinansowania → „do weryfikacji”.
  const sd = szacunekDotacji(args.regulaDotacji ?? null, {
    kategoria: produkt.kategoria, data: args.data ?? new Date(), zMontazem: true, listaZum: produkt.listaZum, koszt: suma,
    dochodNaOsobe: args.dochodNaOsobe, gospodarstwo: args.gospodarstwo,
  });
  return { klasa: args.klasa, produkt, schemat, bom, zalecenia, doWeryfikacji, suma, dotacja: sd.kwota, szacunekDotacji: sd, cennikMontazu, niedozwolonyWRegionie };
}

export function trzyWersje(args: Omit<Parameters<typeof zbudujZestaw>[0], "klasa">) {
  return klasy.map((klasa) => ({ klasa, zestaw: zbudujZestaw({ ...args, klasa }) }));
}

/** „Od X zł” – najniższa osiągalna cena zestawu dla regionu (null, gdy brak cennika). */
export function zMontazemOd(p: Produkt, woj: string, powiat: string, stawki: WierszStawki[]): number | null {
  if (p.cenaBrutto == null || p.mocKw == null || p.klasa == null) return null;
  const z = zbudujZestaw({ kategoria: p.kategoria, mocKw: p.mocKw, klasa: p.klasa, woj, powiat, komin: "z_wkladem", stawki });
  return z && z.produkt.slug === p.slug ? z.suma : null;
}

export const etykietaKlasy: Record<Klasa, string> = { budzet: "Budżet", srednia: "Średnia", premium: "Premium" };
