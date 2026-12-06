/**
 * Mapowanie katalogu z bazy (Prisma) na typy strony publicznej (src/lib/typy.ts). Czyste funkcje – testowalne bez bazy.
 * Zasady: brak wartości = null („brak danych” / „wycena po kontakcie”), zdjęcie tylko z licencją „zielony”,
 * ocena tylko z jawnych kryteriów (do zatwierdzenia) – do tego czasu null.
 */
import type { DefinicjaAtrybutu, Kategoria, Klasa, Licencja, Osprzet, Produkt, TakNie, WymogKominowy } from "@/lib/typy";

export const ETYKIETY_KOMINOWE: Record<string, string> = {
  ciag: "Wymagany ciąg kominowy (min / max)",
  miarkownik: "Regulator ciągu (miarkownik)",
  przekroj: "Min. przekrój / średnica przewodu",
  wysokosc: "Min. wysokość komina",
  tSpalin: "Temperatura spalin",
  wklad: "Wkład kominowy",
  czopuch: "Czopuch (średnica, długość, spadek)",
  wentylacja: "Wentylacja kotłowni",
};

type Dec = { toNumber(): number } | null;
const n = (v: Dec | number | null | undefined) => (v == null ? null : typeof v === "number" ? v : v.toNumber());

export const tn = (v: string): TakNie => (v === "TAK" ? "tak" : v === "NIE" ? "nie" : "nieznane");
export const klasaZBazy = (v: string | null): Klasa | null => (v === "PREMIUM" ? "premium" : v === "SREDNIA" ? "srednia" : v === "BUDZET" ? "budzet" : null);
export const licencjaZBazy = (v: string): Licencja => (v === "ZIELONY" ? "zielony" : v === "ZOLTY" ? "zolty" : "czerwony");
const poziom = (v: string): WymogKominowy["poziom"] => (v === "MUSI" ? "musi" : v === "POWINNO" ? "powinno" : v === "NIE_DOTYCZY" ? "nie_dotyczy" : "do_weryfikacji");

/** Metadane prezentacyjne kategorii (grupa, ikona, opis) z kodu; poziom A/B i sprzedaż bez montażu – z bazy (panel). */
export interface MetaKategorii { grupa: string; ikona: string; opisKrotki: string }

export interface KategoriaZBazy { slug: string; nazwa: string; poziom: string; sprzedazBezMontazu: boolean; rodzic?: { nazwa: string } | null }
export function mapujKategorie(k: KategoriaZBazy, meta?: MetaKategorii): Kategoria {
  return {
    slug: k.slug, nazwa: k.nazwa, poziom: k.poziom === "A" ? "A" : "B", sprzedazBezMontazu: k.sprzedazBezMontazu,
    grupa: meta?.grupa ?? k.rodzic?.nazwa ?? "Inne", ikona: meta?.ikona ?? "plomien", opisKrotki: meta?.opisKrotki ?? "",
  };
}

export interface AtrybutZBazy { klucz: string; etykieta: string; jednostka: string | null; kierunek: string | null }
export const mapujAtrybut = (a: AtrybutZBazy): DefinicjaAtrybutu => ({
  klucz: a.klucz, etykieta: a.etykieta, ...(a.jednostka ? { jednostka: a.jednostka } : {}),
  ...(a.kierunek === "wiecej_lepiej" || a.kierunek === "mniej_lepiej" ? { kierunek: a.kierunek } : {}),
});

export interface ProduktZBazy {
  slug: string; model: string; demo: boolean; status: string; klasa: string | null;
  mocNominalnaKw: Dec; mocMinKw: Dec; mocMaxKw: Dec; gwarancjaLata: number | null;
  listaZum: string; ekoprojekt: string; wymaga3Faz: string; atrybuty: unknown; opis: string | null; zalety: string[]; wady: string[];
  producent: { nazwa: string; licencjaZdjec: string };
  kategoria: { slug: string };
  dokumenty: { rodzaj: string; nazwa: string; url: string }[];
  grafiki: { url: string; licencja: string; wlasciciel: string | null }[];
  wymaganiaKominowe: { klucz: string; wartosc: string | null; jednostka: string | null; poziom: string; sourceUrl: string | null; stronaDokumentu: number | null; dataZrodla: Date | null }[];
}

const RODZAJE_DOK: Record<string, string> = { karta_techniczna: "Karta techniczna", dtr: "DTR / instrukcja montażu", schemat: "Schemat hydrauliczny", deklaracja: "Deklaracja" };

/** Atrybuty: tylko liczby, teksty, wartości logiczne i null (JSONB z panelu). */
function atrybutyZJson(v: unknown): Produkt["atrybuty"] {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const wynik: Produkt["atrybuty"] = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (x === null || typeof x === "number" || typeof x === "string" || typeof x === "boolean") wynik[k] = x === "" ? null : x;
  }
  return wynik;
}

export function mapujProdukt(p: ProduktZBazy, cena: { brutto: number | null; zrodlo: string | null; demo?: boolean }, ocena: number | null = null): Produkt {
  const min = n(p.mocMinKw), max = n(p.mocMaxKw);
  const zielona = p.grafiki.find((g) => g.licencja === "ZIELONY") ?? null;
  return {
    slug: p.slug, producent: p.producent.nazwa, model: p.model, kategoria: p.kategoria.slug, kategoriaDoWeryfikacji: false,
    klasa: klasaZBazy(p.klasa), mocKw: n(p.mocNominalnaKw), zakresMocy: min != null && max != null ? [min, max] : null,
    cenaBrutto: cena.brutto, zrodloCeny: cena.brutto == null ? null : cena.zrodlo, gwarancjaLata: p.gwarancjaLata,
    listaZum: tn(p.listaZum), ekoprojekt: tn(p.ekoprojekt), wymaga3Faz: tn(p.wymaga3Faz), atrybuty: atrybutyZJson(p.atrybuty),
    wymogiKominowe: p.wymaganiaKominowe.map((w) => ({
      klucz: w.klucz, etykieta: ETYKIETY_KOMINOWE[w.klucz] ?? w.klucz,
      wartosc: w.wartosc == null || w.wartosc === "" ? null : `${w.wartosc}${w.jednostka ? ` ${w.jednostka}` : ""}`,
      poziom: poziom(w.poziom),
      ...(w.sourceUrl && w.stronaDokumentu != null && w.dataZrodla ? { zrodlo: { url: w.sourceUrl, strona: w.stronaDokumentu, data: w.dataZrodla.toISOString().slice(0, 10) } } : {}),
    })),
    dokumenty: p.dokumenty.map((d) => ({ rodzaj: RODZAJE_DOK[d.rodzaj] ?? d.rodzaj, nazwa: d.nazwa, url: d.url || null })),
    opis: p.opis, zalety: p.zalety, wady: p.wady, ocena,
    // Zdjęcie publicznie tylko z licencją „zielony” (zasada 7); inaczej status licencji producenta.
    licencjaZdjec: zielona ? "zielony" : licencjaZBazy(p.producent.licencjaZdjec) === "zielony" ? "zolty" : licencjaZBazy(p.producent.licencjaZdjec),
    zdjecie: zielona ? { url: zielona.url, wlasciciel: zielona.wlasciciel } : null,
    status: p.status === "ZWERYFIKOWANE" ? "zweryfikowane" : "do_weryfikacji",
    // Cena pokazowa (wpis cennika „demo”) też oznacza produkt etykietą „demo”.
    demo: p.demo || (cena.brutto != null && !!cena.demo),
  };
}

/** Osprzęt w bazie: Produkt z jestOsprzetem = true; rodzaj, pojemność i jednostka w atrybutach (rodzaj, pojemnoscL, jednostka). */
export function mapujOsprzet(p: ProduktZBazy, cena: number | null, cenaDemo = false): Osprzet | null {
  const a = atrybutyZJson(p.atrybuty);
  const rodzaj = typeof a.rodzaj === "string" ? a.rodzaj : null;
  const klasa = klasaZBazy(p.klasa);
  if (!rodzaj || !klasa) return null; // bez rodzaju i klasy element nie trafi do schematu – do uzupełnienia w panelu
  return {
    slug: p.slug, nazwa: `${p.producent.nazwa} ${p.model}`, rodzaj, klasa, cenaBrutto: cena,
    jednostka: typeof a.jednostka === "string" ? a.jednostka : "szt.", pojemnoscL: typeof a.pojemnoscL === "number" ? a.pojemnoscL : null, demo: p.demo || (cena != null && cenaDemo),
  };
}
