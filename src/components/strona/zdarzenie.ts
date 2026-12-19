"use client";

import { zglosZdarzenieAnalityki } from "@/lib/analityka/przegladarka";
import { zdarzenie } from "@/lib/analityka/zdarzenia";
import type { NazwaZdarzenia } from "@/lib/sciezka/lejek";
import { ETAPY_ANALITYKI, type EtapAnalityki } from "@/lib/analityka/analityka";

/**
 * Wrapper zdarzeń lejka (strefa UX): nazwy UX → wspólna funkcja klienta lejka `zdarzenie()` (bez ciasteczek, /api/sciezka)
 * oraz – dla etapów znanych analityce – zewnętrzna analityka (tylko po zgodzie statystycznej).
 * FORMULARZ_OTWARTY nie jest mapowany: „zapytanie_start” zgłasza <PolaAtrybucji /> w formularzu (bez podwójnego liczenia).
 * Bez danych osobowych: nazwa etapu, kategoria i województwo.
 */
export type ZdarzenieLejka =
  | "START_DOBORU" | "START_PRZEWODNIKA" | "PYTANIE" | "KOD_PODANY" | "KOD_POMINIETY" | "WYNIK"
  | "PRZEWODNIK_WYNIK" | "KARTA_DOMU_PDF" | "KARTA_DOMU_EMAIL" | "FORMULARZ_OTWARTY" | "KALKULATOR_MOCY";

function nazwaLejka(nazwa: ZdarzenieLejka, krok?: number): NazwaZdarzenia | null {
  switch (nazwa) {
    case "START_DOBORU": return "dobor_start";
    case "WYNIK": return "dobor_wynik";
    case "START_PRZEWODNIKA": return "przewodnik_start";
    case "PYTANIE": return krok ? `przewodnik_krok_${krok}` : null;
    case "PRZEWODNIK_WYNIK": return "przewodnik_wynik";
    case "KARTA_DOMU_PDF": case "KARTA_DOMU_EMAIL": return "karta_domu_pdf";
    default: return null;
  }
}

export function zdarzenieLejka(nazwa: ZdarzenieLejka, dane: { kategoria?: string | null; wojewodztwo?: string | null; krok?: number } = {}) {
  if (typeof window === "undefined") return;
  const lejek = nazwaLejka(nazwa, dane.krok);
  if (lejek) zdarzenie(lejek, { kategoria: dane.kategoria ?? null, wojewodztwo: dane.wojewodztwo ?? null });
  if ((ETAPY_ANALITYKI as readonly string[]).includes(nazwa)) {
    zglosZdarzenieAnalityki({ nazwa: nazwa as EtapAnalityki, kategoria: dane.kategoria, wojewodztwo: dane.wojewodztwo });
  }
}
