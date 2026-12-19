import { dzienWarszawa, koniecDniaWarszawa } from "@/lib/czas";
import type { DokumentWymagany, UstawieniaWnioskow } from "@/lib/moduly/ustawienia";

/**
 * Pomoc we wniosku o dotację (15d) – czyste funkcje. Lista dokumentów pochodzi WYŁĄCZNIE z ustawień nadzoru
 * (scenariusze uzupełniane z dokumentów programu). Brak scenariusza lub pusta lista = „do uzupełnienia”, nic nie zgadujemy.
 */

export type Odhaczone = Record<string, { kto: string; kiedy: string }>;
export interface PozycjaListy extends DokumentWymagany { gotowe: boolean; pliki: number; odhaczyl: string | null }

export function dokumentyScenariusza(u: UstawieniaWnioskow, scenariusz: string | null): DokumentWymagany[] | null {
  if (!scenariusz) return null;
  return u.scenariusze.find((s) => s.klucz === scenariusz)?.dokumenty ?? null;
}

/** Checklista dla klienta albo instalatora: pozycje „oba” widzą obie strony. */
export function checklista(
  u: UstawieniaWnioskow, scenariusz: string | null, dla: "klient" | "instalator" | "wszystko",
  pliki: { klucz: string }[], odhaczone: Odhaczone | null,
): PozycjaListy[] | null {
  const lista = dokumentyScenariusza(u, scenariusz);
  if (!lista) return null;
  return lista
    .filter((d) => dla === "wszystko" || d.dla === dla || d.dla === "oba")
    .map((d) => {
      const n = pliki.filter((p) => p.klucz === d.klucz).length;
      const o = odhaczone?.[d.klucz] ?? null;
      return { ...d, pliki: n, odhaczyl: o?.kto ?? null, gotowe: n > 0 || !!o };
    });
}

export const braki = (lista: PozycjaListy[] | null) => (lista ?? []).filter((p) => !p.gotowe);

export function indeksEtapu(u: UstawieniaWnioskow, etap: string): number {
  return u.etapy.findIndex((e) => e.klucz === etap);
}
export const nazwaEtapu = (u: UstawieniaWnioskow, etap: string) => u.etapy.find((e) => e.klucz === etap)?.nazwa ?? etap;

/** Termin to cały dzień kalendarzowy: upływa z końcem tego dnia w czasie polskim. */
export const koniecTerminu = (termin: Date) => koniecDniaWarszawa(dzienWarszawa(termin));

/** Przypomnienie o brakach: gdy jest termin, są braki i do końca dnia terminu zostało ≤ dniPrzypomnienia; najwyżej raz na dobę. */
export function przypomniecOBrakach(p: { termin: Date | null; brakow: number; ostatnio: Date | null }, u: UstawieniaWnioskow, teraz: Date): boolean {
  if (!u.wlaczony || u.dniPrzypomnienia == null || !p.termin || p.brakow === 0) return false;
  const koniec = koniecTerminu(p.termin).getTime();
  if (koniec < teraz.getTime()) return false;
  if (koniec - teraz.getTime() > u.dniPrzypomnienia * 86_400_000) return false;
  return !p.ostatnio || teraz.getTime() - p.ostatnio.getTime() >= 86_400_000;
}

/** Nowy scenariusz lub dokument nie może zdublować klucza (klucz wiąże pliki z pozycją listy). */
export function kluczWolny(istniejace: { klucz: string }[], klucz: string) {
  return !istniejace.some((x) => x.klucz === klucz);
}

/** Klucz z nazwy: „Zaświadczenie o dochodach” → „zaswiadczenie-o-dochodach”. */
export function kluczZNazwy(nazwa: string): string {
  const mapa: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };
  return nazwa.toLowerCase().replace(/[ąćęłńóśźż]/g, (c) => mapa[c]).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "pozycja";
}

export const ZASTRZEZENIE_WNIOSKU = "Pomagamy uporządkować dokumenty i terminy, ale nie składamy wniosku za Ciebie. Decyzję o dotacji podejmuje fundusz.";
