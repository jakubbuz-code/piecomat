/**
 * Walidacja pól formularza zapytania – wspólna dla przeglądarki (komunikaty inline przy wyjściu z pola)
 * i akcji serwera (ta sama treść błędów). Czyste funkcje, komunikaty po polsku.
 */

export const TERMINY = [
  { w: "pilne", e: "Pilnie", o: "zimno w domu, awaria" },
  { w: "w_sezonie", e: "W tym sezonie" },
  { w: "do_3_miesiecy", e: "W ciągu 3 miesięcy" },
  { w: "do_6_miesiecy", e: "W ciągu 6 miesięcy" },
  { w: "nie_wiem", e: "Jeszcze nie wiem", o: "zbieram informacje" },
] as const;

/** Pora kontaktu wybrana przez klienta – przekazywana instalatorowi w danych zapytania. */
export const PORY = [
  { w: "rano", e: "Rano", o: "dni robocze 8–12" },
  { w: "poludnie", e: "W ciągu dnia", o: "dni robocze 12–16" },
  { w: "wieczor", e: "Po pracy", o: "dni robocze 16–20" },
  { w: "sobota", e: "W sobotę", o: "9–14" },
  { w: "dowolna", e: "Obojętnie", o: "dowolna pora w dni robocze" },
] as const;

export type Termin = (typeof TERMINY)[number]["w"];
export type Pora = (typeof PORY)[number]["w"];

export const etykietaPory = (w: string | null | undefined) => PORY.find((p) => p.w === w);

export const KOMUNIKATY = {
  imie: "Podaj imię – tak instalator się do Ciebie zwróci.",
  telefon: "Podaj polski numer telefonu: 9 cyfr, np. 600 100 200 (może być z +48).",
  email: "Adres e-mail wygląda na niepoprawny, np. jan@poczta.pl.",
  kod: "Wpisz kod pocztowy w formacie 00-000, np. 32-020.",
  termin: "Wybierz, kiedy planujesz wymianę ogrzewania.",
  pora: "Wybierz porę, w której instalator może zadzwonić.",
} as const;

export type PoleZapytania = keyof typeof KOMUNIKATY;

export const normalizujTelefonWpis = (v: string) => v.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "");

/** Błąd pola albo null. Puste e-mail jest poprawne (pole opcjonalne). */
export function bladPola(pole: PoleZapytania, wartosc: string): string | null {
  const v = wartosc.trim();
  switch (pole) {
    case "imie": return v.length >= 2 && v.length <= 80 ? null : KOMUNIKATY.imie;
    case "telefon": return /^[1-9]\d{8}$/.test(normalizujTelefonWpis(v)) ? null : KOMUNIKATY.telefon;
    case "email": return v === "" || (v.length <= 120 && /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(v)) ? null : KOMUNIKATY.email;
    case "kod": return /^\d{2}-\d{3}$/.test(v) ? null : KOMUNIKATY.kod;
    case "termin": return TERMINY.some((t) => t.w === v) ? null : KOMUNIKATY.termin;
    case "pora": return PORY.some((t) => t.w === v) ? null : KOMUNIKATY.pora;
  }
}
