import { dzienWarszawa } from "@/lib/czas";
import type { UstawieniaPrzegladow } from "@/lib/moduly/ustawienia";

/**
 * Reguły przeglądów (15c) – czyste funkcje, testowane bez bazy.
 * Interwał: z DTR / warunków gwarancji producenta (pole produktu), a gdy brak – wartość z panelu. Brak obu = brak przypomnień.
 */

export type ZrodloInterwalu = "dtr" | "panel";
export interface Interwal { miesiace: number; zrodlo: ZrodloInterwalu }

export function interwalPrzegladu(interwalProduktuMies: number | null | undefined, u: Pick<UstawieniaPrzegladow, "interwalDomyslnyMies">): Interwal | null {
  if (interwalProduktuMies != null && interwalProduktuMies > 0) return { miesiace: interwalProduktuMies, zrodlo: "dtr" };
  if (u.interwalDomyslnyMies != null && u.interwalDomyslnyMies > 0) return { miesiace: u.interwalDomyslnyMies, zrodlo: "panel" };
  return null;
}

/** Dodaje miesiące w UTC; dzień przycinany do długości miesiąca (31.01 + 1 mies. = 28/29.02). */
export function dodajMiesiace(d: Date, mies: number): Date {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mies, 1, d.getUTCHours(), d.getUTCMinutes()));
  const ostatni = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(d.getUTCDate(), ostatni));
  return r;
}

/** Termin kolejnego przeglądu: od ostatniego wykonanego przeglądu, a bez niego – od daty montażu. */
export function terminPrzegladu(dataMontazu: Date, ostatniPrzeglad: Date | null, interwal: Interwal | null): Date | null {
  if (!interwal) return null;
  return dodajMiesiace(ostatniPrzeglad ?? dataMontazu, interwal.miesiace);
}

export interface StanPrzypomnien {
  termin: Date | null;
  zgoda: boolean; // ostatnia zgoda „przypomnienia_przeglady” udzielona
  wylaczone: boolean; // klient wyłączył przypomnienia
  potwierdzone: boolean; // istnieje zapytanie serwisowe dla tego terminu
  wyslane: Date[]; // daty wysłanych przypomnień dla tego terminu
}

export type DecyzjaPrzypomnienia = { wyslij: true; numer: number } | { wyslij: false; powod: string };

/**
 * Czy wysłać przypomnienie teraz. Pierwsze – `dniPrzed` dni przed terminem; kolejne co `ponowienieDni`,
 * łącznie najwyżej `maksPrzypomnien` (null = jedno). Brak potwierdzenia nie powoduje kontaktu telefonicznego.
 */
export function decyzjaPrzypomnienia(s: StanPrzypomnien, u: UstawieniaPrzegladow, teraz: Date): DecyzjaPrzypomnienia {
  if (!u.wlaczony) return { wyslij: false, powod: "moduł wyłączony" };
  if (!s.termin) return { wyslij: false, powod: "brak interwału (DTR ani panel)" };
  if (u.dniPrzed == null) return { wyslij: false, powod: "brak ustawienia „dni przed terminem”" };
  if (!s.zgoda) return { wyslij: false, powod: "brak zgody na przypomnienia" };
  if (s.wylaczone) return { wyslij: false, powod: "klient wyłączył przypomnienia" };
  if (s.potwierdzone) return { wyslij: false, powod: "klient potwierdził przegląd" };
  const start = s.termin.getTime() - u.dniPrzed * 86_400_000;
  if (teraz.getTime() < start) return { wyslij: false, powod: "za wcześnie" };
  const maks = u.maksPrzypomnien ?? 1;
  if (s.wyslane.length >= maks) return { wyslij: false, powod: "wysłano już wszystkie przypomnienia" };
  if (s.wyslane.length === 0) return { wyslij: true, numer: 1 };
  if (u.ponowienieDni == null) return { wyslij: false, powod: "bez ponowień" };
  const ostatnie = Math.max(...s.wyslane.map((d) => d.getTime()));
  if (teraz.getTime() - ostatnie < u.ponowienieDni * 86_400_000) return { wyslij: false, powod: "przed terminem ponowienia" };
  return { wyslij: true, numer: s.wyslane.length + 1 };
}

/** Ostatnia (najnowsza) decyzja klienta w sprawie zgody danego rodzaju. Brak wpisu = brak zgody. */
export function aktualnaZgoda(zgody: { rodzaj: string; udzielona: boolean; kiedy: Date }[], rodzaj: string): boolean {
  const z = zgody.filter((g) => g.rodzaj === rodzaj).sort((a, b) => b.kiedy.getTime() - a.kiedy.getTime())[0];
  return z?.udzielona ?? false;
}

/**
 * Techniczna tolerancja przerwy w działaniu crona (dni): tyle po planowanym terminie ostatniego przypomnienia
 * instalacja jest jeszcze sprawdzana. Nie jest parametrem merytorycznym przeglądów.
 */
export const TOLERANCJA_CRONA_DNI = 30;
const DOBA = 86_400_000;

/**
 * Okno dat bazowych (ostatni przegląd albo montaż), dla których przypomnienie może być teraz należne – zawężenie
 * zapytania crona. Termin = baza + interwał; przypomnienia od (termin − dniPrzed) do ostatniego ponowienia.
 * null = brak interwału albo brak ustawienia „dni przed” (nic do wysłania).
 */
export function oknoBazyPrzegladu(interwaly: (number | null | undefined)[], u: UstawieniaPrzegladow, teraz: Date): { od: Date; do: Date } | null {
  const i = interwaly.filter((x): x is number => x != null && x > 0);
  if (!i.length || u.dniPrzed == null) return null;
  const min = Math.min(...i), max = Math.max(...i);
  const ponowienia = ((u.maksPrzypomnien ?? 1) - 1) * (u.ponowienieDni ?? 0);
  const terminMaks = new Date(teraz.getTime() + u.dniPrzed * DOBA); // pierwsze przypomnienie już należne
  const terminMin = new Date(teraz.getTime() + (u.dniPrzed - ponowienia - TOLERANCJA_CRONA_DNI) * DOBA); // ostatnie jeszcze należne
  return { od: dodajMiesiace(terminMin, -max), do: dodajMiesiace(terminMaks, -min) };
}

/** Zmiana statusu zapytania serwisowego: bez cofania z „wykonane”, bez daty wykonania z przyszłości (czas polski). */
export function sprawdzZmianeSerwisu(przed: string, po: string, data: string, teraz: Date): string | null {
  if (przed === "WYKONANE" && po !== "WYKONANE") return "Przegląd oznaczony jako wykonany nie może wrócić do wcześniejszego statusu.";
  if (po === "UMOWIONE" && !data) return "Podaj datę wizyty.";
  if (po === "WYKONANE" && data && data > dzienWarszawa(teraz)) return "Data wykonania przeglądu nie może być z przyszłości.";
  return null;
}

export const ETYKIETY_SERWISU = { NOWE: "Nowe – do umówienia", UMOWIONE: "Umówione", WYKONANE: "Wykonane", ANULOWANE: "Anulowane" } as const;
