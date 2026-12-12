"use client";

/**
 * Cienki wrapper zdarzeń lejka porównywarki i „Gdzie kupić”.
 * TODO (architekt): podłączyć do wspólnej funkcji klienta analityki (src/lib/analityka).
 *
 * Wrapper tylko ogłasza zdarzenie w obrębie strony (CustomEvent „pcm:zdarzenie”) – niczego nie zapisuje ani nie wysyła.
 * Sprawdzenie zgody na cookies statystyczne należy do odbiorcy (analityki). Celowo bez importu zgodyCookies:
 * moduły porównywarki nie mogą zależeć od zgód, reklam ani ofert (test src/lib/reklamy/niezaleznosc.test.ts).
 * Bez danych osobowych – tylko slug modelu, kategoria, miejsce na stronie, liczba.
 */
export type NazwaZdarzenia =
  | "dodaj_do_porownania"
  | "usun_z_porownania"
  | "otworz_porownanie"
  | "klik_gdzie_kupic"
  | "klik_montaz";

export interface DaneZdarzenia { slug?: string; kategoria?: string; miejsce?: string; liczba?: number }

export const NAZWA_ZDARZENIA_DOM = "pcm:zdarzenie";

export function zdarzenie(nazwa: NazwaZdarzenia, dane: DaneZdarzenia = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAZWA_ZDARZENIA_DOM, { detail: { nazwa, ...dane } }));
}
