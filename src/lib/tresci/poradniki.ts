/**
 * Poradniki z plików MDX (content/poradniki/*.mdx, bezpieczny podzbiór – zob. ./mdx.ts).
 * Zasada nadrzędna: liczba (kwota, próg, data) tylko z linkiem https do oficjalnego źródła w tym samym akapicie
 * i z sekcją „## Źródła”; data sprawdzenia źródeł = pole `aktualizacja` (pilnuje tego mdx.test.ts).
 * Wszystkie treści to SZKICE do akceptacji przez właściciela.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { hrefWewnetrzny, parsujMdx, type Blok } from "./mdx";

export interface Poradnik {
  slug: string;
  tytul: string;
  opis: string;
  /** Opis do wyszukiwarek (120–160 znaków), zgodny z treścią poradnika. */
  metaOpis: string;
  status: string;
  /** Data aktualizacji treści; „do uzupełnienia” do czasu akceptacji. */
  aktualizacja: string;
  bloki: Blok[];
  /** Wejście do doboru na końcu poradnika. */
  cta: { tekst: string; href: string };
  /** Poradnik dostępny jako PDF (lead magnet za e-mail). */
  pdf: boolean;
  /** Źródło pliku – do wersjonowania wygenerowanego PDF. */
  zrodlo: string;
}

export const KATALOG_PORADNIKOW = path.join(process.cwd(), "content", "poradniki");

const WYMAGANE = ["tytul", "opis", "metaOpis", "status", "aktualizacja", "ctaTekst", "ctaHref"] as const;

export function poradnikZPliku(slug: string, zrodlo: string): Poradnik {
  const { meta, bloki } = parsujMdx(zrodlo);
  for (const k of WYMAGANE) if (!meta[k]) throw new Error(`Poradnik ${slug}: brak pola „${k}” w nagłówku.`);
  if (!hrefWewnetrzny(meta.ctaHref)) throw new Error(`Poradnik ${slug}: ctaHref musi być ścieżką wewnętrzną.`);
  return {
    slug, tytul: meta.tytul, opis: meta.opis, metaOpis: meta.metaOpis, status: meta.status, aktualizacja: meta.aktualizacja,
    bloki, cta: { tekst: meta.ctaTekst, href: meta.ctaHref }, pdf: meta.pdf === "tak", zrodlo,
  };
}

export function wczytajPoradniki(katalog = KATALOG_PORADNIKOW): Poradnik[] {
  return readdirSync(katalog)
    .filter((n) => /^[a-z0-9-]+\.mdx$/.test(n))
    .sort()
    .map((n) => poradnikZPliku(n.replace(/\.mdx$/, ""), readFileSync(path.join(katalog, n), "utf8")));
}

export const poradniki: Poradnik[] = wczytajPoradniki();

export const poradnik = (slug: string) => poradniki.find((p) => p.slug === slug);

/** Poradnik wysyłany jako PDF za adres e-mail (sekcja 13). */
export const poradnikPdf = () => poradniki.find((p) => p.pdf) ?? null;
