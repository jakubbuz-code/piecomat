"use client";

import { zglosZdarzenieAnalityki } from "@/lib/analityka/przegladarka";
import { ETAPY_Z_PRZEGLADARKI } from "@/lib/sciezka/lejek";
import { ETAPY_ANALITYKI, type EtapAnalityki } from "@/lib/analityka/analityka";

/**
 * Cienki wrapper zdarzeń lejka (strefa UX). Dziś: etapy znane serwerowi (START_DOBORU, WYNIK) trafiają do /api/sciezka
 * (raport konwersji 15h), a każdy etap znany analityce – do analityki (tylko po zgodzie statystycznej).
 * Pozostałe nazwy to miejsca wywołań czekające na funkcję klienta lejka od architekta – dziś nic nie wysyłają.
 * Bez danych osobowych: nazwa etapu, kategoria i województwo.
 */
export type ZdarzenieLejka =
  | "START_DOBORU" | "START_PRZEWODNIKA" | "PYTANIE" | "KOD_PODANY" | "KOD_POMINIETY" | "WYNIK"
  | "KARTA_DOMU_PDF" | "KARTA_DOMU_EMAIL" | "FORMULARZ_OTWARTY" | "KALKULATOR_MOCY";

export function zdarzenieLejka(nazwa: ZdarzenieLejka, dane: { kategoria?: string | null; wojewodztwo?: string | null; krok?: number } = {}) {
  if (typeof window === "undefined") return;
  if ((ETAPY_Z_PRZEGLADARKI as readonly string[]).includes(nazwa)) {
    const tresc = JSON.stringify({ etap: nazwa, kategoria: dane.kategoria ?? null, wojewodztwo: dane.wojewodztwo ?? null });
    try {
      if (navigator.sendBeacon) navigator.sendBeacon("/api/sciezka", new Blob([tresc], { type: "application/json" }));
      else void fetch("/api/sciezka", { method: "POST", body: tresc, keepalive: true }).catch(() => {});
    } catch {}
  }
  if ((ETAPY_ANALITYKI as readonly string[]).includes(nazwa)) {
    zglosZdarzenieAnalityki({ nazwa: nazwa as EtapAnalityki, kategoria: dane.kategoria, wojewodztwo: dane.wojewodztwo });
  }
}
