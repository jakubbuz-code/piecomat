/**
 * Odczyt feedów produktowych sklepów (bez zależności zewnętrznych, bez scrapowania stron):
 * - Ceneo XML (`<offers><o id url price avail>…<name/><attrs><a name="EAN"/>…`) – standard polskich sklepów,
 * - Google Merchant (RSS `<item>` / Atom `<entry>` z polami `g:`),
 * - CSV z nagłówkiem (kolumny jak w FEED_CSV_KOLUMNY, separator wykrywany).
 * Wynik: pozycje z kluczem, EAN / kodem producenta, ceną brutto, adresem oferty i dostępnością + błędy wierszy.
 */
import { dekoduj, normalizujKod, oczyscEan, parsujCsv, parsujLiczbe, poprawnyEan, wykryjSeparator, type Dziesietny } from "@/lib/hurtownie/csv";
import type { Dostepnosc } from "./oferty";

export interface PozycjaFeedu {
  /** numer pozycji w pliku (od 1) – do komunikatów */
  l: number;
  /** identyfikator pozycji w feedzie (id oferty sklepu; bez id – EAN albo kod producenta) */
  klucz: string;
  ean: string | null;
  kodProducenta: string | null;
  nazwa: string | null;
  cenaBrutto: number;
  url: string;
  dostepnosc: Dostepnosc;
  kosztDostawy: number | null;
  dostawaOpis: string | null;
}

export interface BladFeedu { l: number; powod: string }
export interface WynikFeedu { format: "ceneo" | "google" | "csv"; pozycje: PozycjaFeedu[]; bledy: BladFeedu[] }

/** Kolumny pliku CSV (nagłówek, wielkość liter bez znaczenia). Wymagane: cena_brutto, url oraz ean albo kod_producenta. */
export const FEED_CSV_KOLUMNY = ["id", "ean", "kod_producenta", "nazwa", "cena_brutto", "url", "dostepnosc", "koszt_dostawy", "dostawa"] as const;

export const MAKS_POZYCJI = 50_000;

// ───────── pomocnicze XML ─────────

const ENCJE: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function tekstXml(s: string): string {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(s);
  if (cdata) return cdata[1].trim();
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const kod = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(kod) && kod > 0 && kod < 0x110000 ? String.fromCodePoint(kod) : m;
      }
      return ENCJE[e.toLowerCase()] ?? m;
    })
    .trim();
}

function atrybuty(znacznik: string): Record<string, string> {
  const w: Record<string, string> = {};
  for (const m of znacznik.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) w[m[1].toLowerCase()] = tekstXml(m[2] ?? m[3] ?? "");
  return w;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Treść pierwszego elementu o nazwie (z prefiksem przestrzeni nazw albo bez), np. dziecko(x, "g:price", "price"). */
function dziecko(xml: string, ...nazwy: string[]): string | null {
  for (const n of nazwy) {
    const m = new RegExp(`<${esc(n)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(n)}>`, "i").exec(xml);
    if (m) return tekstXml(m[1]);
  }
  return null;
}

function cenaZTekstu(v: string | null | undefined): number | null {
  if (!v) return null;
  const s = v.replace(/[A-Z]{3}/g, "").replace(/zł/gi, "").trim();
  const dz: Dziesietny = s.includes(".") ? "." : s.includes(",") ? "," : ".";
  const n = parsujLiczbe(s, dz);
  return n != null && n > 0 ? Math.round(n * 100) / 100 : null;
}

function kosztZTekstu(v: string | null | undefined): number | null {
  if (v == null || v.trim() === "") return null;
  if (/^\s*(0+([.,]0+)?|gratis|darmowa|bezpłatna)\s*(pln|zł)?\s*$/i.test(v)) return 0;
  return cenaZTekstu(v);
}

/**
 * Dostępność: kody Ceneo (1, 3, 7, 14, 90, 99, 110), wartości Google (in stock, out of stock, preorder, backorder)
 * i polskie opisy z CSV. Nieznana wartość = BRAK_INFORMACJI (nie zgadujemy).
 */
export function dostepnoscZFeedu(v: string | null | undefined): Dostepnosc {
  const s = (v ?? "").trim().toLowerCase().replace(/_/g, " ");
  if (!s) return "BRAK_INFORMACJI";
  const kody: Record<string, Dostepnosc> = { "1": "DOSTEPNY", "3": "DO_3_DNI", "7": "DO_TYGODNIA", "14": "POWYZEJ_TYGODNIA", "90": "NA_ZAMOWIENIE", "99": "BRAK_INFORMACJI", "110": "NA_ZAMOWIENIE", "0": "NIEDOSTEPNY" };
  if (s in kody) return kody[s];
  if (/^(in stock|instock|dostępny|dostepny|tak|w magazynie|dostępny od ręki)$/.test(s)) return "DOSTEPNY";
  if (/^(out of stock|outofstock|niedostępny|niedostepny|brak|nie|wyprzedany|discontinued)$/.test(s)) return "NIEDOSTEPNY";
  if (/^(preorder|pre-order|backorder|na zamówienie|na zamowienie|przedsprzedaż|przedsprzedaz)$/.test(s)) return "NA_ZAMOWIENIE";
  if (/do 3 dni/.test(s)) return "DO_3_DNI";
  if (/do (7 dni|tygodnia)/.test(s)) return "DO_TYGODNIA";
  return "BRAK_INFORMACJI";
}

/** Tylko adresy http(s) – w feedzie nie przepuszczamy javascript:, data: itp. */
export function bezpiecznyUrlOferty(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function eanZPola(v: string | null | undefined): string | null {
  if (!v) return null;
  const e = oczyscEan(v);
  return poprawnyEan(e) ? e : null;
}

interface Surowa { l: number; id: string | null; ean: string | null; kod: string | null; nazwa: string | null; cena: string | null; url: string | null; avail: string | null; dostawa: string | null; dostawaOpis: string | null }

function zbuduj(s: Surowa, bledy: BladFeedu[]): PozycjaFeedu | null {
  const cena = cenaZTekstu(s.cena);
  if (cena == null) { bledy.push({ l: s.l, powod: "Brak albo niepoprawna cena brutto." }); return null; }
  const url = bezpiecznyUrlOferty(s.url);
  if (!url) { bledy.push({ l: s.l, powod: "Brak albo niepoprawny adres oferty (wymagany http/https)." }); return null; }
  const ean = eanZPola(s.ean);
  const kod = s.kod?.trim() ? s.kod.trim() : null;
  const klucz = s.id?.trim() || (ean ? `ean:${ean}` : kod ? `kod:${normalizujKod(kod)}` : "");
  if (!klucz) { bledy.push({ l: s.l, powod: "Pozycja bez id, EAN i kodu producenta – nie da się jej rozpoznać." }); return null; }
  if (klucz.length > 200) { bledy.push({ l: s.l, powod: "Identyfikator pozycji dłuższy niż 200 znaków." }); return null; }
  return {
    l: s.l, klucz, ean, kodProducenta: kod, nazwa: s.nazwa?.slice(0, 300) ?? null, cenaBrutto: cena, url,
    dostepnosc: dostepnoscZFeedu(s.avail), kosztDostawy: kosztZTekstu(s.dostawa), dostawaOpis: s.dostawaOpis?.slice(0, 120) || null,
  };
}

// ───────── formaty ─────────

function ceneo(xml: string, bledy: BladFeedu[]): PozycjaFeedu[] {
  const wynik: PozycjaFeedu[] = [];
  let l = 0;
  for (const m of xml.matchAll(/<o(\s[^>]*)?>([\s\S]*?)<\/o>/g)) {
    l++;
    const a = atrybuty(m[1] ?? "");
    const tresc = m[2];
    const attrs: Record<string, string> = {};
    for (const x of tresc.matchAll(/<a\s+name\s*=\s*(?:"([^"]*)"|'([^']*)')\s*>([\s\S]*?)<\/a>/gi)) attrs[(x[1] ?? x[2]).toLowerCase().replace(/[\s-]/g, "_")] = tekstXml(x[3]);
    const p = zbuduj({
      l, id: a.id ?? null, ean: attrs.ean ?? attrs.gtin ?? null, kod: attrs.kod_producenta ?? attrs.kod ?? null,
      nazwa: dziecko(tresc, "name"), cena: a.price ?? null, url: a.url ?? null, avail: a.avail ?? null, dostawa: null, dostawaOpis: null,
    }, bledy);
    if (p) wynik.push(p);
  }
  return wynik;
}

function google(xml: string, bledy: BladFeedu[]): PozycjaFeedu[] {
  const wynik: PozycjaFeedu[] = [];
  let l = 0;
  for (const m of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
    l++;
    const t = m[2];
    const wysylka = dziecko(t, "g:shipping");
    const link = dziecko(t, "g:link", "link") ?? atrybuty(/<link\s[^>]*href[^>]*>/i.exec(t)?.[0] ?? "").href ?? null;
    const p = zbuduj({
      l, id: dziecko(t, "g:id", "id"), ean: dziecko(t, "g:gtin", "gtin"), kod: dziecko(t, "g:mpn", "mpn"),
      nazwa: dziecko(t, "g:title", "title"), cena: dziecko(t, "g:sale_price", "sale_price") ?? dziecko(t, "g:price", "price"), url: link,
      avail: dziecko(t, "g:availability", "availability"), dostawa: wysylka ? dziecko(wysylka, "g:price", "price") : null, dostawaOpis: null,
    }, bledy);
    if (p) wynik.push(p);
  }
  return wynik;
}

function csv(tekst: string, bledy: BladFeedu[]): PozycjaFeedu[] {
  const { rekordy, bledy: bp } = parsujCsv(tekst, wykryjSeparator(tekst));
  bledy.push(...bp);
  if (!rekordy.length) return [];
  const nag = rekordy[0].k.map((k) => k.trim().toLowerCase().replace(/[\s-]/g, "_"));
  const ix = (n: string) => nag.indexOf(n);
  if (ix("cena_brutto") < 0 || ix("url") < 0 || (ix("ean") < 0 && ix("kod_producenta") < 0 && ix("id") < 0)) {
    bledy.push({ l: rekordy[0].l, powod: `Brak wymaganych kolumn w nagłówku. Wymagane: cena_brutto, url oraz id, ean albo kod_producenta. Dozwolone: ${FEED_CSV_KOLUMNY.join(", ")}.` });
    return [];
  }
  const pole = (r: string[], n: string) => (ix(n) >= 0 ? r[ix(n)]?.trim() || null : null);
  const wynik: PozycjaFeedu[] = [];
  for (const r of rekordy.slice(1)) {
    if (r.k.every((x) => !x.trim())) continue;
    const p = zbuduj({
      l: r.l, id: pole(r.k, "id"), ean: pole(r.k, "ean"), kod: pole(r.k, "kod_producenta"), nazwa: pole(r.k, "nazwa"), cena: pole(r.k, "cena_brutto"),
      url: pole(r.k, "url"), avail: pole(r.k, "dostepnosc"), dostawa: pole(r.k, "koszt_dostawy"), dostawaOpis: pole(r.k, "dostawa"),
    }, bledy);
    if (p) wynik.push(p);
  }
  return wynik;
}

/** Bajty pliku → pozycje. Format rozpoznawany po treści (XML Ceneo, XML Google, w pozostałych przypadkach CSV). */
export function czytajFeed(bajty: Uint8Array): WynikFeedu {
  const { tekst } = dekoduj(bajty);
  const bledy: BladFeedu[] = [];
  const poczatek = tekst.trimStart().slice(0, 2000);
  let format: WynikFeedu["format"];
  let pozycje: PozycjaFeedu[];
  if (poczatek.startsWith("<")) {
    if (/<offers[\s>]/i.test(tekst.slice(0, 20000)) || /<o\s[^>]*price=/i.test(tekst.slice(0, 20000))) { format = "ceneo"; pozycje = ceneo(tekst, bledy); }
    else { format = "google"; pozycje = google(tekst, bledy); }
  } else { format = "csv"; pozycje = csv(tekst, bledy); }
  if (pozycje.length > MAKS_POZYCJI) {
    bledy.push({ l: 0, powod: `Plik ma ${pozycje.length} pozycji – wczytano pierwsze ${MAKS_POZYCJI}.` });
    pozycje = pozycje.slice(0, MAKS_POZYCJI);
  }
  // Ten sam klucz dwa razy – zostaje pierwsza pozycja, druga to błąd (nie zgadujemy, która cena jest właściwa).
  const widziane = new Set<string>();
  const unikalne = pozycje.filter((p) => {
    if (widziane.has(p.klucz)) { bledy.push({ l: p.l, powod: `Powtórzony identyfikator pozycji „${p.klucz}” – pominięto.` }); return false; }
    widziane.add(p.klucz);
    return true;
  });
  return { format, pozycje: unikalne, bledy };
}

/**
 * Link partnerski: szablon z „{url}” (adres oferty zakodowany) albo „{url_surowy}”; pusty szablon = adres z feedu.
 * „{klik}” = identyfikator zapisanego kliknięcia (KlikniecieOferty.id) przekazywany sieci/sklepowi jako subID –
 * pozwala sparować raport konwersji sklepu z kliknięciem, miejscem i modelem. Bez zapisanego kliknięcia (robot, limit)
 * „{klik}” zostaje pusty. Wynik musi być adresem https/http – inaczej null (oferta nie zostanie pokazana).
 */
export function linkPartnerski(urlOferty: string, szablon: string | null | undefined, klik: string | null = null): string | null {
  if (!szablon?.trim()) return bezpiecznyUrlOferty(urlOferty);
  const s = szablon.trim();
  if (!s.includes("{url}") && !s.includes("{url_surowy}")) return null;
  const idKliku = klik && /^[a-z0-9]{1,40}$/i.test(klik) ? klik : "";
  return bezpiecznyUrlOferty(s.replaceAll("{klik}", encodeURIComponent(idKliku)).replaceAll("{url}", encodeURIComponent(urlOferty)).replaceAll("{url_surowy}", urlOferty));
}
