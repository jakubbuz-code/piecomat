/**
 * Masowy import urządzeń z pliku CSV (Excel → „CSV UTF-8” albo CSV ze średnikiem).
 * Czysta logika: parsowanie, walidacja wierszy, dopasowanie do istniejących produktów i raport.
 * Zapis do bazy: src/lib/produkty/importSerwer.ts.
 *
 * Zasady:
 * - puste pole = brak danych (null) – nic nie zgadujemy; przy aktualizacji puste pole NIE kasuje istniejącej wartości
 *   (wyjątek: produkt pokazowy „demo” – wtedy importowane pola są nadpisywane w całości, także pustymi);
 * - wiersz z jakimkolwiek parametrem wymaga zrodlo_url (zasada „podaj źródło”);
 * - walidacja tylko typów i niesprzeczności (moc_min ≤ moc_nominalna ≤ moc_max), bez limitów branżowych;
 * - dopasowanie: EAN → kod producenta → slug (producent + model); dopasowany = aktualizacja zamiast duplikatu;
 * - import zawsze ustawia status „do weryfikacji” i demo = false.
 */
import { dekoduj, normalizujEan, normalizujKod, oczyscEan, parsujCsv, parsujLiczbe, poprawnyEan, wykryjSeparator } from "@/lib/hurtownie/csv";
import { slugProduktu } from "./nowy";

/** Kolumny podstawowe w kolejności szablonu. Atrybuty kategorii: „atr:<klucz>”. */
export const KOLUMNY_PODSTAWOWE = [
  "producent", "model", "kategoria", "kod_producenta", "ean",
  "moc_nominalna_kw", "moc_min_kw", "moc_max_kw", "klasa_energetyczna", "lista_zum", "ekoprojekt", "wymaga_3_faz",
  "gwarancja_lata", "wymiary", "waga_kg", "zasilanie", "opis", "zrodlo_url", "karta_techniczna_url", "dtr_url",
] as const;
export type KolumnaPodstawowa = (typeof KOLUMNY_PODSTAWOWE)[number];

/** Kolumny, które są parametrami technicznymi – ich wypełnienie wymaga zrodlo_url. */
const KOLUMNY_PARAMETROW: KolumnaPodstawowa[] = [
  "moc_nominalna_kw", "moc_min_kw", "moc_max_kw", "klasa_energetyczna", "lista_zum", "ekoprojekt", "wymaga_3_faz",
  "gwarancja_lata", "wymiary", "waga_kg", "zasilanie",
];

export const PREFIKS_ATRYBUTU = "atr:";
export const LIMIT_WIERSZY = 2000;

export interface DefinicjaAtrybutuImportu { klucz: string; etykieta: string; typ: string; opcje?: unknown }
export interface KategoriaImportu { slug: string; nazwa: string; atrybuty: DefinicjaAtrybutuImportu[] }
export interface ProduktIstniejacy {
  id: string; slug: string; ean: string | null; kodProducenta: string | null; producent: string; model: string;
  kategoria: string; demo: boolean; dokumenty: string[]; atrybuty: Record<string, unknown> | null;
}
export interface KontekstImportu { kategorie: KategoriaImportu[]; produkty: ProduktIstniejacy[]; producenci: string[] }

export type TakNie = "TAK" | "NIE" | "NIEZNANE";

/** Wartości odczytane z wiersza. undefined = kolumny nie ma w pliku albo pole puste (brak danych). */
export interface DaneWiersza {
  producent: string; model: string; kategoria: string; slug: string;
  ean: string | null; kodProducenta: string | null;
  mocNominalnaKw: number | null; mocMinKw: number | null; mocMaxKw: number | null;
  klasaEnergetyczna: string | null; listaZum: TakNie; ekoprojekt: TakNie; wymaga3Faz: TakNie;
  gwarancjaLata: number | null; wymiary: string | null; wagaKg: number | null; zasilanie: string | null;
  opis: string | null; sourceUrl: string | null;
  atrybuty: Record<string, string | number | null>;
  dokumenty: { rodzaj: "karta_techniczna" | "dtr"; url: string }[];
}

export type SposobDopasowania = "ean" | "kod_producenta" | "slug";
export interface PozycjaImportu {
  wiersz: number;
  akcja: "nowy" | "aktualizacja";
  dane: DaneWiersza;
  produktId: string | null;
  /** slug istniejącego produktu (aktualizacja) albo nowy slug */
  slug: string;
  dopasowanoPo: SposobDopasowania | null;
  /** aktualizacja produktu pokazowego: pola nadpisywane w całości (także pustymi) */
  nadpiszWszystko: boolean;
  ostrzezenia: string[];
}
export interface BladWiersza { wiersz: number; powod: string }
export interface RaportImportu {
  nowe: PozycjaImportu[];
  aktualizowane: PozycjaImportu[];
  bledy: BladWiersza[];
  /** błąd całego pliku (brak wymaganych kolumn, pusty plik) – wtedy nic nie importujemy */
  bladPliku: string | null;
  nieznaneKolumny: string[];
  kodowanie: string;
  separator: string;
}

const pustyRaport = (bladPliku: string | null, kodowanie = "", separator = ""): RaportImportu =>
  ({ nowe: [], aktualizowane: [], bledy: [], bladPliku, nieznaneKolumny: [], kodowanie, separator });

/** Nagłówek → klucz kolumny: małe litery, spacje i myślniki jako „_”; atrybut zachowuje klucz po prefiksie. */
export function normalizujNaglowek(n: string): string {
  const s = n.replace(/^\ufeff/, "").trim();
  const m = /^atr\s*:\s*(.+)$/i.exec(s);
  if (m) return PREFIKS_ATRYBUTU + m[1].trim();
  return s.toLowerCase().replace(/[\s-]+/g, "_");
}

const URL_RE = /^https?:\/\/\S+$/i;

/** „tak”/„nie”/puste → TAK/NIE/NIEZNANE; inne wartości = błąd. */
export function parsujTakNie(v: string): TakNie | null {
  const s = v.trim().toLowerCase();
  if (s === "") return "NIEZNANE";
  if (s === "tak" || s === "t") return "TAK";
  if (s === "nie" || s === "n") return "NIE";
  if (s === "nieznane" || s === "brak danych") return "NIEZNANE";
  return null;
}

/** Liczba nieujemna z przecinkiem albo kropką; null = puste; NaN = błąd zapisu. */
function liczba(v: string): number | null {
  const s = v.trim();
  if (s === "") return null;
  const n = parsujLiczbe(s, s.includes(",") && !s.includes(".") ? "," : "auto");
  return n == null ? Number.NaN : n;
}

/** Walidacja i odczyt jednego wiersza. Zwraca dane albo listę powodów błędu. */
export function odczytajWiersz(pole: (k: string) => string, kat: KategoriaImportu | undefined, kolumnyAtrybutow: string[]): { dane: DaneWiersza } | { bledy: string[] } {
  const bledy: string[] = [];
  const tekst = (k: KolumnaPodstawowa, maks: number) => {
    const v = pole(k).trim();
    if (v.length > maks) bledy.push(`${k}: maks. ${maks} znaków.`);
    return v || null;
  };
  const producent = pole("producent").trim();
  const model = pole("model").trim();
  const kategoria = pole("kategoria").trim();
  if (producent.length < 2) bledy.push("Brak producenta (min. 2 znaki).");
  if (producent.length > 80) bledy.push("producent: maks. 80 znaków.");
  if (!model) bledy.push("Brak modelu.");
  if (model.length > 120) bledy.push("model: maks. 120 znaków.");
  if (!kategoria) bledy.push("Brak kategorii (slug z listy kategorii).");
  else if (!kat) bledy.push(`Nieznana kategoria „${kategoria}”.`);

  const num = (k: KolumnaPodstawowa, calkowita = false) => {
    const n = liczba(pole(k));
    if (n == null) return null;
    if (Number.isNaN(n)) { bledy.push(`${k}: „${pole(k).trim()}” to nie liczba (przecinek dziesiętny, bez jednostek i separatorów tysięcy).`); return null; }
    if (n < 0) { bledy.push(`${k}: liczba nie może być ujemna.`); return null; }
    if (calkowita && !Number.isInteger(n)) { bledy.push(`${k}: podaj liczbę całkowitą.`); return null; }
    return n;
  };
  const mocNominalnaKw = num("moc_nominalna_kw");
  const mocMinKw = num("moc_min_kw");
  const mocMaxKw = num("moc_max_kw");
  if (mocMinKw != null && mocMaxKw != null && mocMinKw > mocMaxKw) bledy.push("Moc minimalna większa od maksymalnej.");
  if (mocMinKw != null && mocNominalnaKw != null && mocMinKw > mocNominalnaKw) bledy.push("Moc minimalna większa od nominalnej.");
  if (mocMaxKw != null && mocNominalnaKw != null && mocNominalnaKw > mocMaxKw) bledy.push("Moc nominalna większa od maksymalnej.");
  const gwarancjaLata = num("gwarancja_lata", true);
  const wagaKg = num("waga_kg");

  const tn = (k: KolumnaPodstawowa): TakNie => {
    const w = parsujTakNie(pole(k));
    if (w == null) { bledy.push(`${k}: wpisz „tak”, „nie” albo zostaw puste.`); return "NIEZNANE"; }
    return w;
  };
  const listaZum = tn("lista_zum");
  const ekoprojekt = tn("ekoprojekt");
  const wymaga3Faz = tn("wymaga_3_faz");

  const eanWpisany = oczyscEan(pole("ean"));
  let ean: string | null = null;
  if (eanWpisany) {
    if (/e\+/i.test(eanWpisany)) bledy.push(`EAN „${eanWpisany}” zapisany przez Excel w notacji naukowej – sformatuj kolumnę jako Tekst i wpisz ponownie.`);
    else if (!poprawnyEan(eanWpisany)) bledy.push(`Niepoprawny EAN „${eanWpisany}” (8, 12, 13 albo 14 cyfr z poprawną cyfrą kontrolną).`);
    else ean = eanWpisany;
  }
  const kodProducenta = pole("kod_producenta").trim().slice(0, 80) || null;
  if (kodProducenta && !normalizujKod(kodProducenta)) bledy.push("Kod producenta nie może składać się z samych separatorów.");

  const url = (k: KolumnaPodstawowa) => {
    const v = pole(k).trim();
    if (!v) return null;
    if (!URL_RE.test(v)) { bledy.push(`${k}: adres musi zaczynać się od http:// lub https://.`); return null; }
    return v;
  };
  const sourceUrl = url("zrodlo_url");
  const karta = url("karta_techniczna_url");
  const dtr = url("dtr_url");

  const atrybuty: Record<string, string | number | null> = {};
  let saAtrybuty = false;
  for (const kolumna of kolumnyAtrybutow) {
    const v = pole(kolumna).trim();
    const klucz = kolumna.slice(PREFIKS_ATRYBUTU.length);
    const def = kat?.atrybuty.find((a) => a.klucz.toLowerCase() === klucz.toLowerCase());
    if (!v) { if (def) atrybuty[def.klucz] = null; continue; }
    if (!kat) continue;
    if (!def) { bledy.push(`Atrybut „${klucz}” nie należy do kategorii ${kat.slug}.`); continue; }
    saAtrybuty = true;
    if (v.length > 200) { bledy.push(`${kolumna}: maks. 200 znaków.`); continue; }
    if (def.typ === "liczba") {
      const n = liczba(v);
      if (n == null || Number.isNaN(n)) { bledy.push(`${kolumna}: „${v}” to nie liczba.`); continue; }
      atrybuty[def.klucz] = n;
    } else if (def.typ === "tak_nie") {
      const w = parsujTakNie(v);
      if (w == null || w === "NIEZNANE") { bledy.push(`${kolumna}: wpisz „tak” albo „nie”.`); continue; }
      atrybuty[def.klucz] = w === "TAK" ? "tak" : "nie";
    } else if (def.typ === "lista" && Array.isArray(def.opcje) && def.opcje.length) {
      const opcja = (def.opcje as unknown[]).map(String).find((o) => o.toLowerCase() === v.toLowerCase());
      if (!opcja) { bledy.push(`${kolumna}: „${v}” spoza listy (${(def.opcje as unknown[]).map(String).join(", ")}).`); continue; }
      atrybuty[def.klucz] = opcja;
    } else {
      // jak w edycji produktu: wartość liczbowa zapisywana jako liczba, reszta jako tekst
      const n = liczba(v);
      atrybuty[def.klucz] = n != null && !Number.isNaN(n) ? n : v;
    }
  }

  const klasaEnergetyczna = tekst("klasa_energetyczna", 20);
  const wymiary = tekst("wymiary", 200);
  const zasilanie = tekst("zasilanie", 200);
  const opis = tekst("opis", 5000);

  const saParametry = saAtrybuty || KOLUMNY_PARAMETROW.some((k) => pole(k).trim() !== "");
  if (saParametry && !sourceUrl) bledy.push("Wiersz zawiera parametry – podaj zrodlo_url (karta techniczna, EPREL, lista ZUM).");

  if (bledy.length) return { bledy };
  const dokumenty: DaneWiersza["dokumenty"] = [];
  if (karta) dokumenty.push({ rodzaj: "karta_techniczna", url: karta });
  if (dtr) dokumenty.push({ rodzaj: "dtr", url: dtr });
  return {
    dane: {
      producent, model, kategoria: kat!.slug, slug: slugProduktu(producent, model), ean, kodProducenta,
      mocNominalnaKw, mocMinKw, mocMaxKw, klasaEnergetyczna, listaZum, ekoprojekt, wymaga3Faz,
      gwarancjaLata, wymiary, wagaKg, zasilanie, opis, sourceUrl, atrybuty, dokumenty,
    },
  };
}

/** Indeksy istniejących produktów do dopasowania: EAN (GTIN-14), kod producenta (znormalizowany), slug. */
function zbudujIndeksy(produkty: ProduktIstniejacy[]) {
  const poEan = new Map<string, ProduktIstniejacy>();
  const poKodzie = new Map<string, ProduktIstniejacy[]>();
  const poSlugu = new Map<string, ProduktIstniejacy>();
  for (const p of produkty) {
    if (p.ean) poEan.set(normalizujEan(p.ean), p);
    if (p.kodProducenta) {
      const k = normalizujKod(p.kodProducenta);
      if (k) poKodzie.set(k, [...(poKodzie.get(k) ?? []), p]);
    }
    poSlugu.set(p.slug, p);
  }
  return { poEan, poKodzie, poSlugu };
}

/**
 * Cały plik (tekst po dekodowaniu) → raport importu. Nic nie zapisuje.
 * Ten sam raport służy do podglądu (tryb próbny) i do właściwego importu.
 */
export function przygotujImport(tekst: string, ctx: KontekstImportu, opcje: { kodowanie?: string } = {}): RaportImportu {
  const separator = wykryjSeparator(tekst);
  const { rekordy, bledy: bledyCsv } = parsujCsv(tekst, separator);
  const sep = separator === "\t" ? "tabulator" : separator;
  if (!rekordy.length) return pustyRaport("Plik jest pusty.", opcje.kodowanie ?? "", sep);
  const [nagl, ...wiersze] = rekordy;
  const kolumny = nagl.k.map(normalizujNaglowek);
  const brak = (["producent", "model", "kategoria"] as const).filter((k) => !kolumny.includes(k));
  if (brak.length) return pustyRaport(`Brak wymaganych kolumn: ${brak.join(", ")}. Pobierz szablon CSV z panelu.`, opcje.kodowanie ?? "", sep);
  if (wiersze.length > LIMIT_WIERSZY) return pustyRaport(`Za dużo wierszy (${wiersze.length}); maks. ${LIMIT_WIERSZY} w jednym pliku – podziel plik.`, opcje.kodowanie ?? "", sep);
  const powtorzone = kolumny.filter((k, i) => k && kolumny.indexOf(k) !== i);
  if (powtorzone.length) return pustyRaport(`Powtórzone kolumny: ${[...new Set(powtorzone)].join(", ")}.`, opcje.kodowanie ?? "", sep);

  const znane = new Set<string>(KOLUMNY_PODSTAWOWE);
  const kolumnyAtrybutow = kolumny.filter((k) => k.startsWith(PREFIKS_ATRYBUTU));
  const nieznaneKolumny = kolumny.filter((k) => k && !znane.has(k) && !k.startsWith(PREFIKS_ATRYBUTU));

  const raport: RaportImportu = { ...pustyRaport(null, opcje.kodowanie ?? "", sep), nieznaneKolumny };
  for (const b of bledyCsv) raport.bledy.push({ wiersz: b.l, powod: b.powod });

  const kategorie = new Map(ctx.kategorie.map((k) => [k.slug.toLowerCase(), k]));
  const producenci = new Map(ctx.producenci.map((p) => [p.toLowerCase(), p]));
  const { poEan, poKodzie, poSlugu } = zbudujIndeksy(ctx.produkty);
  const uzyteProdukty = new Map<string, number>(); // id albo slug nowego → wiersz
  const uzyteEany = new Map<string, number>();

  for (const r of wiersze) {
    if (r.k.every((v) => v.trim() === "")) continue;
    const pole = (k: string) => { const i = kolumny.indexOf(k); return i >= 0 ? (r.k[i] ?? "") : ""; };
    const kat = kategorie.get(pole("kategoria").trim().toLowerCase());
    const w = odczytajWiersz(pole, kat, kolumnyAtrybutow);
    if ("bledy" in w) { raport.bledy.push({ wiersz: r.l, powod: w.bledy.join(" ") }); continue; }
    const d = w.dane;
    d.producent = producenci.get(d.producent.toLowerCase()) ?? d.producent; // bez duplikatów „viessmann” / „Viessmann”
    d.slug = slugProduktu(d.producent, d.model);
    if (!d.slug) { raport.bledy.push({ wiersz: r.l, powod: "Z producenta i modelu nie da się utworzyć adresu produktu." }); continue; }

    // Dopasowanie: EAN → kod producenta → slug
    const ean14 = d.ean ? normalizujEan(d.ean) : null;
    let cel: ProduktIstniejacy | null = null, po: SposobDopasowania | null = null;
    if (ean14 && poEan.has(ean14)) { cel = poEan.get(ean14)!; po = "ean"; }
    if (!cel && d.kodProducenta) {
      const kandydaci = (poKodzie.get(normalizujKod(d.kodProducenta)) ?? []).filter((p) => p.producent.toLowerCase() === d.producent.toLowerCase());
      if (kandydaci.length > 1) { raport.bledy.push({ wiersz: r.l, powod: `Kod producenta „${d.kodProducenta}” ma kilka produktów (${kandydaci.map((p) => p.slug).join(", ")}) – dodaj EAN.` }); continue; }
      if (kandydaci.length === 1) { cel = kandydaci[0]; po = "kod_producenta"; }
    }
    const poNazwie = poSlugu.get(d.slug);
    if (cel && poNazwie && poNazwie.id !== cel.id) {
      raport.bledy.push({ wiersz: r.l, powod: `${po === "ean" ? "EAN" : "Kod producenta"} wskazuje produkt ${cel.slug}, a producent + model – produkt ${poNazwie.slug}. Popraw identyfikatory.` });
      continue;
    }
    if (!cel && poNazwie) { cel = poNazwie; po = "slug"; }

    if (ean14) {
      const wlasciciel = poEan.get(ean14);
      if (wlasciciel && cel && wlasciciel.id !== cel.id) { raport.bledy.push({ wiersz: r.l, powod: `EAN ${d.ean} ma już inny produkt (${wlasciciel.slug}).` }); continue; }
      const wczesniej = uzyteEany.get(ean14);
      if (wczesniej) { raport.bledy.push({ wiersz: r.l, powod: `EAN ${d.ean} powtarza się w pliku (wiersz ${wczesniej}).` }); continue; }
      uzyteEany.set(ean14, r.l);
    }
    const kluczCelu = cel ? cel.id : `nowy:${d.slug}`;
    const wczesniej = uzyteProdukty.get(kluczCelu);
    if (wczesniej) { raport.bledy.push({ wiersz: r.l, powod: `Ten sam produkt co w wierszu ${wczesniej} – zostaw jeden wiersz.` }); continue; }
    uzyteProdukty.set(kluczCelu, r.l);

    const ostrzezenia: string[] = [];
    if (cel) {
      if (cel.kategoria !== d.kategoria) ostrzezenia.push(`Kategoria w pliku (${d.kategoria}) różni się od kategorii produktu (${cel.kategoria}) – kategoria zostanie zmieniona.`);
      if (cel.demo) ostrzezenia.push("Produkt był pokazowy (demo): importowane pola zostaną nadpisane w całości, puste = brak danych.");
      if (po !== "slug" && (cel.producent.toLowerCase() !== d.producent.toLowerCase() || cel.model !== d.model)) ostrzezenia.push(`Dopasowano po ${po === "ean" ? "EAN" : "kodzie producenta"} do „${cel.producent} ${cel.model}” – nazwa zostanie zaktualizowana.`);
    }
    if (!d.sourceUrl) ostrzezenia.push("Bez parametrów i źródła – uzupełnij w edycji produktu.");
    const pozycja: PozycjaImportu = {
      wiersz: r.l, akcja: cel ? "aktualizacja" : "nowy", dane: d, produktId: cel?.id ?? null,
      slug: cel?.slug ?? d.slug, dopasowanoPo: po, nadpiszWszystko: !!cel?.demo, ostrzezenia,
    };
    (cel ? raport.aktualizowane : raport.nowe).push(pozycja);
  }
  raport.bledy.sort((a, b) => a.wiersz - b.wiersz);
  return raport;
}

/** Bajty pliku → raport (dekodowanie UTF-8 / UTF-16 / CP1250 jak w cennikach hurtowni). */
export function przygotujImportZBajtow(bajty: Uint8Array, ctx: KontekstImportu): RaportImportu {
  const { tekst, kodowanie } = dekoduj(bajty);
  return przygotujImport(tekst, ctx, { kodowanie });
}

/**
 * Dane do zapisu produktu z pozycji importu (bez relacji). Przy zwykłej aktualizacji puste pola są pomijane
 * (nie kasujemy istniejących danych); przy produkcie demo i przy nowym produkcie – zapisujemy także null.
 */
export function polaProduktu(p: PozycjaImportu, atrybutyIstniejace: Record<string, unknown> | null) {
  const d = p.dane;
  const wszystko = p.akcja === "nowy" || p.nadpiszWszystko;
  const pola: Record<string, unknown> = {
    mocNominalnaKw: d.mocNominalnaKw, mocMinKw: d.mocMinKw, mocMaxKw: d.mocMaxKw, klasaEnergetyczna: d.klasaEnergetyczna,
    gwarancjaLata: d.gwarancjaLata, wymiary: d.wymiary, wagaKg: d.wagaKg, zasilanie: d.zasilanie, opis: d.opis, sourceUrl: d.sourceUrl,
    ean: d.ean, kodProducenta: d.kodProducenta,
  };
  const tn: Record<string, TakNie> = { listaZum: d.listaZum, ekoprojekt: d.ekoprojekt, wymaga3Faz: d.wymaga3Faz };
  const wynik: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(pola)) if (wszystko || v != null) wynik[k] = v;
  for (const [k, v] of Object.entries(tn)) if (wszystko || v !== "NIEZNANE") wynik[k] = v;
  const noweAtrybuty = Object.fromEntries(Object.entries(d.atrybuty).filter(([, v]) => wszystko || v != null));
  const atrybuty = wszystko ? noweAtrybuty : { ...(atrybutyIstniejace ?? {}), ...noweAtrybuty };
  return { ...wynik, atrybuty, status: "DO_WERYFIKACJI" as const, demo: false, zweryfikowano: null, zweryfikowal: null };
}

/** Wiersz nagłówków szablonu dla kategorii (kolumny podstawowe + atr:<klucz> z definicji atrybutów). */
export function naglowkiSzablonu(kat: KategoriaImportu | null): string[] {
  return [...KOLUMNY_PODSTAWOWE, ...(kat?.atrybuty.map((a) => PREFIKS_ATRYBUTU + a.klucz) ?? [])];
}

const poleCsv = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * Szablon CSV: separator „;”, UTF-8 z BOM (Excel poprawnie pokazuje polskie znaki), CRLF.
 * Tylko nagłówki (bez wiersza przykładowego – nie wymyślamy danych). Opis kolumn: INSTRUKCJA.md i strona importu.
 */
export function szablonCsv(kat: KategoriaImportu | null, wiersze: string[][] = []): string {
  const linie = [naglowkiSzablonu(kat), ...wiersze].map((w) => w.map(poleCsv).join(";"));
  return "\ufeff" + linie.join("\r\n") + "\r\n";
}

/** Produkt z bazy do eksportu w formacie importu (do poprawek w Excelu i ponownego importu). */
export interface ProduktDoEksportu {
  producent: string; model: string; kategoria: string; kodProducenta: string | null; ean: string | null;
  mocNominalnaKw: number | null; mocMinKw: number | null; mocMaxKw: number | null; klasaEnergetyczna: string | null;
  listaZum: TakNie; ekoprojekt: TakNie; wymaga3Faz: TakNie; gwarancjaLata: number | null; wymiary: string | null; wagaKg: number | null;
  zasilanie: string | null; opis: string | null; sourceUrl: string | null; kartaUrl: string | null; dtrUrl: string | null;
  atrybuty: Record<string, unknown> | null;
}

const liczbaPl = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
const takNiePl = (v: TakNie) => (v === "TAK" ? "tak" : v === "NIE" ? "nie" : "");

/** Wiersz CSV w kolejności naglowkiSzablonu(kat); brak danych = puste pole. */
export function wierszEksportu(p: ProduktDoEksportu, kat: KategoriaImportu | null): string[] {
  const podstawowe: Record<KolumnaPodstawowa, string> = {
    producent: p.producent, model: p.model, kategoria: p.kategoria, kod_producenta: p.kodProducenta ?? "", ean: p.ean ?? "",
    moc_nominalna_kw: liczbaPl(p.mocNominalnaKw), moc_min_kw: liczbaPl(p.mocMinKw), moc_max_kw: liczbaPl(p.mocMaxKw),
    klasa_energetyczna: p.klasaEnergetyczna ?? "", lista_zum: takNiePl(p.listaZum), ekoprojekt: takNiePl(p.ekoprojekt), wymaga_3_faz: takNiePl(p.wymaga3Faz),
    gwarancja_lata: p.gwarancjaLata == null ? "" : String(p.gwarancjaLata), wymiary: p.wymiary ?? "", waga_kg: liczbaPl(p.wagaKg), zasilanie: p.zasilanie ?? "",
    opis: p.opis ?? "", zrodlo_url: p.sourceUrl ?? "", karta_techniczna_url: p.kartaUrl ?? "", dtr_url: p.dtrUrl ?? "",
  };
  const atr = (kat?.atrybuty ?? []).map((a) => {
    const v = p.atrybuty?.[a.klucz];
    return v == null ? "" : typeof v === "number" ? liczbaPl(v) : String(v);
  });
  return [...KOLUMNY_PODSTAWOWE.map((k) => podstawowe[k]), ...atr];
}
