/**
 * Faktury (15i): wyliczenie kwot, numeracja, statusy. Logika bez bazy – testowana w vitest.
 * Stawka VAT pochodzi wyłącznie z Konfiguracja (null = fakturowanie wyłączone, „do ustalenia”).
 */
import type { DaneSprzedawcy } from "./ustawienia";

export type StatusFaktury = "ROBOCZA" | "WYSLANA" | "PRZYJETA" | "ODRZUCONA";

export const ETYKIETY_FAKTURY: Record<StatusFaktury, string> = {
  ROBOCZA: "robocza",
  WYSLANA: "wysłana do KSeF",
  PRZYJETA: "przyjęta w KSeF",
  ODRZUCONA: "odrzucona przez KSeF",
};

export interface PozycjaFaktury {
  nazwa: string;
  ilosc: number;
  /** Wartość brutto pozycji w groszach. */
  bruttoGrosze: number;
}

export interface Nabywca {
  nazwa: string;
  nip: string;
  adres: string | null;
}

export interface KwotyFaktury {
  nettoGrosze: number;
  vatGrosze: number;
  bruttoGrosze: number;
}

/**
 * Kwoty z wartości brutto (kwota zapłacona przez instalatora). VAT = brutto × s / (100 + s),
 * zaokrąglenie do grosza „połowa w górę” – arytmetyka całkowita, bez float.
 * Uwaga: sposób fakturowania doładowań (np. zaliczkowa czy przy rozliczeniu) – do potwierdzenia z księgową.
 */
export function kwotyZBrutto(bruttoGrosze: number, stawkaVatProc: number): KwotyFaktury {
  if (!Number.isSafeInteger(bruttoGrosze) || bruttoGrosze <= 0) throw new Error("Kwota brutto musi być dodatnią liczbą groszy.");
  if (!Number.isInteger(stawkaVatProc) || stawkaVatProc < 0 || stawkaVatProc > 100) throw new Error("Niepoprawna stawka VAT.");
  const licznik = bruttoGrosze * stawkaVatProc, mianownik = 100 + stawkaVatProc;
  const vatGrosze = Math.floor((2 * licznik + mianownik) / (2 * mianownik));
  return { nettoGrosze: bruttoGrosze - vatGrosze, vatGrosze, bruttoGrosze };
}

/** Numer faktury: FV/<rok>/<nr 5 cyfr>. Format do potwierdzenia z księgową. */
export const numerFaktury = (rok: number, nr: number) => `FV/${rok}/${String(nr).padStart(5, "0")}`;

/** Dozwolone przejścia statusów. Przyjętej faktury się nie zmienia – tylko korekta (osobny dokument). */
const PRZEJSCIA: Record<StatusFaktury, StatusFaktury[]> = {
  ROBOCZA: ["WYSLANA"],
  WYSLANA: ["PRZYJETA", "ODRZUCONA"],
  PRZYJETA: [],
  ODRZUCONA: [],
};

export const mozliwePrzejscie = (z: StatusFaktury, na: StatusFaktury) => PRZEJSCIA[z].includes(na);

/** Dane przekazywane do adaptera KSeF. */
export interface DaneFakturyKsef {
  numer: string;
  dataWystawienia: Date;
  sprzedawca: DaneSprzedawcy;
  nabywca: Nabywca;
  pozycje: PozycjaFaktury[];
  stawkaVatProc: number;
  kwoty: KwotyFaktury;
}
