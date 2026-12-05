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

export type SeriaFaktur = "FV" | "TEST";

/** Seria numeracji: faktury z płatności testowych (demo) mają osobny licznik i prefiks TEST. */
export const seriaFaktury = (demo: boolean): SeriaFaktur => (demo ? "TEST" : "FV");

/** Numer faktury: <seria>/<rok>/<nr 5 cyfr>, np. FV/2026/00001 albo TEST/2026/00001. Format do potwierdzenia z księgową. */
export const numerFaktury = (rok: number, nr: number, seria: SeriaFaktur = "FV") => `${seria}/${rok}/${String(nr).padStart(5, "0")}`;

const STREFA = "Europe/Warsaw";
const czesciDaty = new Intl.DateTimeFormat("en-CA", { timeZone: STREFA, year: "numeric", month: "2-digit", day: "2-digit" });

/** Data kalendarzowa w strefie Europe/Warsaw (rok numeracji, data wystawienia w KSeF): { rok, iso: "RRRR-MM-DD" }. */
export function dataPolska(d: Date): { rok: number; iso: string } {
  const c = Object.fromEntries(czesciDaty.formatToParts(d).map((x) => [x.type, x.value]));
  return { rok: Number(c.year), iso: `${c.year}-${c.month}-${c.day}` };
}

const czesciCzasu = new Intl.DateTimeFormat("en-CA", { timeZone: STREFA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** Przesunięcie strefy Europe/Warsaw względem UTC (ms) w chwili t. */
function przesunieciePolskie(t: number): number {
  const c = Object.fromEntries(czesciCzasu.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(Number(c.year), Number(c.month) - 1, Number(c.day), Number(c.hour), Number(c.minute), Number(c.second)) - Math.floor(t / 1000) * 1000;
}

/** Początek dnia kalendarzowego „RRRR-MM-DD” w strefie Europe/Warsaw jako chwila UTC (uwzględnia czas letni). */
export function poczatekDniaPolskiego(iso: string): Date {
  const utc = Date.parse(`${iso}T00:00:00Z`);
  // Dwa przybliżenia: północ w Polsce nigdy nie wypada w godzinie zmiany czasu (zmiana o 2:00/3:00).
  return new Date(utc - przesunieciePolskie(utc - przesunieciePolskie(utc)));
}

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
