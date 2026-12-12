"use client";

import { NAZWA_CIASTKA_ZGOD, ciasteczkoZNaglowka, moznaMierzyc } from "@/lib/zgodyCookies";

/**
 * Cienki wrapper zdarzeń lejka porównywarki i „Gdzie kupić”.
 * TODO (architekt): podmienić na wspólną funkcję klienta analityki (src/lib/analityka), gdy obsłuży te nazwy zdarzeń.
 * Do tego czasu: tylko po zgodzie statystycznej, zdarzenie trafia do window.pcmZdarzenia i jako CustomEvent
 * „pcm:zdarzenie” – nic nie jest wysyłane na zewnątrz. Bez danych osobowych (tylko slug modelu, kategoria, miejsce).
 */
export type NazwaZdarzenia =
  | "dodaj_do_porownania"
  | "usun_z_porownania"
  | "otworz_porownanie"
  | "klik_gdzie_kupic"
  | "klik_montaz";

export interface DaneZdarzenia { slug?: string; kategoria?: string; miejsce?: string; liczba?: number }

export function zdarzenie(nazwa: NazwaZdarzenia, dane: DaneZdarzenia = {}) {
  if (typeof window === "undefined") return;
  if (!moznaMierzyc(ciasteczkoZNaglowka(document.cookie, NAZWA_CIASTKA_ZGOD))) return;
  const z = { nazwa, ...dane, czas: Date.now() };
  const w = window as unknown as { pcmZdarzenia?: unknown[] };
  (w.pcmZdarzenia ??= []).push(z);
  window.dispatchEvent(new CustomEvent("pcm:zdarzenie", { detail: z }));
}
