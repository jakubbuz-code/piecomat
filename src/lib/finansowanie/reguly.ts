import type { PrzykladReprezentatywny, UstawieniaFinansowania } from "@/lib/moduly/ustawienia";

/**
 * Finansowanie (15e) – czyste funkcje. Kalkulator i przykład reprezentatywny WYŁĄCZNIE z parametrów partnera
 * wpisanych w panelu. Żadnych własnych stóp ani RRSO: pusty parametr = moduł ukryty.
 */

export function przykladKompletny(p: PrzykladReprezentatywny): boolean {
  return Object.values(p).every((v) => v != null);
}

/** Powody, dla których moduł jest ukryty (pusta lista = widoczny). */
export function brakiFinansowania(u: UstawieniaFinansowania): string[] {
  const b: string[] = [];
  if (!u.wlaczony) b.push("moduł wyłączony");
  if (!u.partner.trim()) b.push("nazwa partnera");
  if (u.rrsoProc == null) b.push("RRSO");
  if (u.oprocentowanieProc == null) b.push("oprocentowanie");
  if (u.prowizjaProc == null) b.push("prowizja");
  if (!u.okresyMies.length) b.push("okresy kredytowania");
  if (!przykladKompletny(u.przyklad)) b.push("przykład reprezentatywny (wszystkie pola)");
  return b;
}

export const modulWidoczny = (u: UstawieniaFinansowania) => brakiFinansowania(u).length === 0;

/**
 * Rata orientacyjna (raty równe) z parametrów partnera: prowizja doliczona do kwoty kredytu,
 * oprocentowanie nominalne roczne / 12. Wynik w groszach (zaokrąglenie w górę). null, gdy brak parametrów.
 */
export function rataOrientacyjna(kwotaGrosze: number, okresMies: number, u: Pick<UstawieniaFinansowania, "oprocentowanieProc" | "prowizjaProc">): number | null {
  if (u.oprocentowanieProc == null || u.prowizjaProc == null) return null;
  if (!Number.isFinite(kwotaGrosze) || kwotaGrosze <= 0 || !Number.isInteger(okresMies) || okresMies <= 0) return null;
  const kapital = kwotaGrosze * (1 + u.prowizjaProc / 100);
  const r = u.oprocentowanieProc / 100 / 12;
  const rata = r === 0 ? kapital / okresMies : (kapital * r) / (1 - Math.pow(1 + r, -okresMies));
  return Math.ceil(rata);
}

export function sprawdzKwote(kwotaGrosze: number, okresMies: number, u: UstawieniaFinansowania): string | null {
  if (!Number.isSafeInteger(kwotaGrosze) || kwotaGrosze <= 0) return "Podaj kwotę.";
  if (u.kwotaMinGrosze != null && kwotaGrosze < u.kwotaMinGrosze) return "Kwota poniżej minimum partnera.";
  if (u.kwotaMaxGrosze != null && kwotaGrosze > u.kwotaMaxGrosze) return "Kwota powyżej maksimum partnera.";
  if (!u.okresyMies.includes(okresMies)) return "Wybierz okres z listy.";
  return null;
}

/** Adapter partnera finansowego. Partner zostanie wybrany później – do tego czasu atrapa. */
export interface DanePartnera { numerZapytania: string; imie: string; telefon: string; email: string | null; kwotaGrosze: number; okresMies: number }
export interface PartnerFinansowy {
  nazwa: string;
  przekaz(d: DanePartnera): Promise<{ ok: boolean; idPartnera: string | null; odpowiedz: string }>;
}
export const atrapaPartnera: PartnerFinansowy = {
  nazwa: "atrapa",
  przekaz: async (d) => ({ ok: true, idPartnera: `ATRAPA-${d.numerZapytania}`, odpowiedz: "nie przekazano – partner finansowy niewybrany (atrapa)" }),
};
