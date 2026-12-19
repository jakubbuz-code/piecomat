"use server";

import { lokalizacja } from "@/lib/regiony/serwer";
import { rekomendowanyInstalator } from "@/lib/przydzialy/serwer";
import { KOD_POCZTOWY } from "./przewodnikLogika";

export interface MiejsceDomu {
  kod: string;
  gmina: string;
  powiat: string;
  wojewodztwo: string;
  /** Strefa klimatyczna z bazy kodów (TERYT); null = do weryfikacji. */
  strefa: number | null;
  instalator: { nazwa: string; miasto: string | null; demo: boolean } | null;
  demo: boolean;
}

/**
 * Kod pocztowy z przewodnika → gmina, powiat i instalator, który tam działa (kolejka przydziałów, bez płatnego wpływu).
 * Bez danych osobowych. Kod nieznany = null (wynik pokaże „bez cen montażu i instalatora”).
 */
export async function sprawdzKod(kod: string, kategoria: string | null = null): Promise<MiejsceDomu | null> {
  if (typeof kod !== "string" || !KOD_POCZTOWY.test(kod)) return null;
  try {
    const lok = await lokalizacja(kod);
    if (!lok) return null;
    const inst = await rekomendowanyInstalator(lok.wojewodztwo, lok.powiat, kategoria);
    return {
      kod, gmina: lok.gmina, powiat: lok.powiat, wojewodztwo: lok.wojewodztwo, strefa: lok.strefa, demo: lok.demo,
      instalator: inst ? { nazwa: inst.nazwa, miasto: inst.miasto ?? null, demo: inst.demo } : null,
    };
  } catch (e) {
    console.error("Przewodnik: błąd sprawdzania kodu", e);
    return null;
  }
}
