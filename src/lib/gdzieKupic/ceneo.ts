/**
 * Adapter Ceneo Program Partnerski (API dla wydawców) – ATRAPA.
 * Klucz API Ceneo wydaje tylko dla działającej strony kierującej ruch do Ceneo (kontakt: dział partnerski Ceneo).
 * Dopóki nie ma klucza i dokumentacji metod, adapter niczego nie pobiera i nie zgaduje formatu odpowiedzi.
 * Po otrzymaniu klucza: uzupełnić pobierzOfertyCeneo() według dokumentacji i zwracać PozycjaFeedu[].
 */
import type { PozycjaFeedu } from "./feed";

export type WynikCeneo = { ok: true; pozycje: PozycjaFeedu[] } | { ok: false; blad: string };

export const kluczCeneo = () => process.env.CENEO_KLUCZ_API?.trim() || null;

export async function pobierzOfertyCeneo(): Promise<WynikCeneo> {
  if (!kluczCeneo()) return { ok: false, blad: "Brak klucza API Ceneo (zmienna CENEO_KLUCZ_API). Klucz wydaje Ceneo po akceptacji strony w Programie Partnerskim." };
  return { ok: false, blad: "Adapter Ceneo czeka na dokumentację API wydawcy – klucz jest ustawiony, ale pobieranie nie zostało jeszcze zaimplementowane." };
}
