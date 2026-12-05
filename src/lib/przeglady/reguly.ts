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

export const ETYKIETY_SERWISU = { NOWE: "Nowe – do umówienia", UMOWIONE: "Umówione", WYKONANE: "Wykonane", ANULOWANE: "Anulowane" } as const;
