/**
 * Schowek porównania („Dodaj do porównania”): do 4 modeli jednej kategorii. Czyste funkcje – stan trzymany
 * w localStorage (przeglądarka) i w adresie strony (?m= / ?porownaj=), żeby porównanie dało się udostępnić.
 */
import { MAKS_POROWNANIA } from "./modele";

export interface PozycjaSchowka { slug: string; nazwa: string; kategoria: string }
export interface StanSchowka { kategoria: string | null; pozycje: PozycjaSchowka[] }
export type WynikDodania = "dodano" | "juz_jest" | "pelny" | "nowa_kategoria";

export const PUSTY_SCHOWEK: StanSchowka = { kategoria: null, pozycje: [] };
export const KLUCZ_SCHOWKA = "pcm:porownanie:v1";

/**
 * Dodanie modelu. Porównujemy tylko w ramach jednej kategorii: model z innej kategorii zaczyna nowe porównanie
 * (wynik „nowa_kategoria” – interfejs mówi o tym klientowi). Pełny schowek (4) – bez zmian.
 */
export function dodaj(stan: StanSchowka, p: PozycjaSchowka): { stan: StanSchowka; wynik: WynikDodania } {
  if (stan.pozycje.some((x) => x.slug === p.slug)) return { stan, wynik: "juz_jest" };
  if (stan.kategoria && stan.kategoria !== p.kategoria && stan.pozycje.length) return { stan: { kategoria: p.kategoria, pozycje: [p] }, wynik: "nowa_kategoria" };
  if (stan.pozycje.length >= MAKS_POROWNANIA) return { stan, wynik: "pelny" };
  return { stan: { kategoria: p.kategoria, pozycje: [...stan.pozycje, p] }, wynik: "dodano" };
}

export function usun(stan: StanSchowka, slug: string): StanSchowka {
  const pozycje = stan.pozycje.filter((x) => x.slug !== slug);
  return { kategoria: pozycje.length ? stan.kategoria : null, pozycje };
}

/** Odczyt z localStorage – odporny na uszkodzone lub obce dane. */
export function odczytaj(tekst: string | null | undefined): StanSchowka {
  if (!tekst) return PUSTY_SCHOWEK;
  try {
    const v = JSON.parse(tekst) as Partial<StanSchowka>;
    if (!v || !Array.isArray(v.pozycje)) return PUSTY_SCHOWEK;
    const pozycje = v.pozycje
      .filter((x): x is PozycjaSchowka => !!x && typeof x.slug === "string" && typeof x.nazwa === "string" && typeof x.kategoria === "string" && /^[a-z0-9-]{1,120}$/.test(x.slug))
      .map((x) => ({ slug: x.slug, nazwa: x.nazwa.slice(0, 120), kategoria: x.kategoria.slice(0, 120) }));
    const kategoria = pozycje[0]?.kategoria ?? null;
    return { kategoria, pozycje: pozycje.filter((x) => x.kategoria === kategoria).slice(0, MAKS_POROWNANIA) };
  } catch {
    return PUSTY_SCHOWEK;
  }
}

/** Stan z adresu (np. /porownaj/modele?m=…) – zastępuje schowek, gdy różni się od zapisanego. */
export function zAdresu(pozycje: PozycjaSchowka[]): StanSchowka {
  const kategoria = pozycje[0]?.kategoria ?? null;
  return { kategoria, pozycje: pozycje.filter((x) => x.kategoria === kategoria).slice(0, MAKS_POROWNANIA) };
}

export const takieSame = (a: StanSchowka, b: StanSchowka) => a.pozycje.map((x) => x.slug).join(",") === b.pozycje.map((x) => x.slug).join(",");
