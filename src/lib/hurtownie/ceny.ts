/**
 * Cena sprzedaży produktu (sekcja 6 specyfikacji). Kolejność źródeł:
 *  1. cennik hurtowni (najniższa aktualna cena zakupu netto spośród hurtowni) + reguła marży + stawka VAT z Konfiguracja;
 *     brak reguły marży albo stawki VAT → „wycena po kontakcie” (nie przechodzimy do źródła 2, bo cennik hurtowni jest);
 *  2. gdy brak cennika hurtowni: cena wpisana w panelu (średnia rynkowa + 5%, zaokrąglona w górę do 10 zł);
 *  3. brak obu → „wycena po kontakcie”.
 * Marże i VAT nie mają wartości domyślnych – nic nie jest wymyślane.
 * Kwoty liczone dokładnie (Decimal); netto i brutto z wartości niezaokrąglonych, każda osobno do grosza (ROUND_HALF_UP).
 * Ceny dla klienta pokazujemy brutto (decyzja właściciela).
 */
import { Prisma } from "@/generated/prisma/browser";

const Decimal = Prisma.Decimal;
type Dec = InstanceType<typeof Decimal>;
const D = (v: number | string | Dec) => new Decimal(v);

export type Zakres = "GLOBALNA" | "KATEGORIA" | "PRODUCENT" | "PRODUKT";

export interface WierszCeny {
  zakupNetto: number | null;
  sprzedazBrutto: number | null;
  zrodlo: string;
  hurtowniaId: string | null;
  obowiazujeOd: Date;
  /** chwila zapisu – rozstrzyga remis obowiazujeOd (nowszy wpis wygrywa) */
  utworzono?: Date;
  /** false = hurtownia wyłączona – jej cen nie bierzemy pod uwagę */
  hurtowniaAktywna?: boolean;
  demo?: boolean;
}

export interface WierszMarzy {
  zakres: Zakres;
  kategoriaId: string | null;
  producentId: string | null;
  produktId: string | null;
  /** null = reguła wyłączona dla tego zakresu */
  marzaProc: number | null;
  obowiazujeOd: Date;
  utworzono?: Date;
}

export interface ProduktDoCeny { id: string; kategoriaId: string; kategoriaRodzicId?: string | null; producentId: string }

export interface Marza { proc: number; zakres: Zakres; opis: string }

const ETYKIETY_ZAKRESU: Record<Zakres, string> = { PRODUKT: "marża produktu", PRODUCENT: "marża producenta", KATEGORIA: "marża kategorii", GLOBALNA: "marża globalna" };
export { ETYKIETY_ZAKRESU };

/** Czy wpis a jest nowszy od b: późniejsze obowiazujeOd, a przy remisie późniejsze utworzono. */
export function nowszy(a: { obowiazujeOd: Date; utworzono?: Date }, b: { obowiazujeOd: Date; utworzono?: Date }): boolean {
  const r = a.obowiazujeOd.getTime() - b.obowiazujeOd.getTime();
  if (r !== 0) return r > 0;
  return (a.utworzono?.getTime() ?? 0) > (b.utworzono?.getTime() ?? 0);
}

const celReguly = (r: WierszMarzy) => r.produktId ?? r.producentId ?? r.kategoriaId ?? "*";

/** Obowiązująca reguła dla zakresu i celu: najnowszy wiersz z obowiazujeOd ≤ teraz (może wyłączać – marzaProc null). */
function aktualna(reguly: WierszMarzy[], zakres: Zakres, cel: string, teraz: Date): WierszMarzy | null {
  let w: WierszMarzy | null = null;
  for (const r of reguly) {
    if (r.zakres !== zakres || celReguly(r) !== cel || r.obowiazujeOd > teraz) continue;
    if (!w || nowszy(r, w)) w = r;
  }
  return w;
}

/** Kolejność: produkt → producent → kategoria (własna, potem nadrzędna) → globalna. */
export function wybierzMarze(reguly: WierszMarzy[], p: ProduktDoCeny, teraz = new Date()): Marza | null {
  const kandydaci: [Zakres, string | null | undefined][] = [
    ["PRODUKT", p.id], ["PRODUCENT", p.producentId], ["KATEGORIA", p.kategoriaId], ["KATEGORIA", p.kategoriaRodzicId], ["GLOBALNA", "*"],
  ];
  for (const [zakres, cel] of kandydaci) {
    if (!cel) continue;
    const r = aktualna(reguly, zakres, cel, teraz);
    if (r?.marzaProc != null) return { proc: r.marzaProc, zakres, opis: `${ETYKIETY_ZAKRESU[zakres]} ${r.marzaProc.toLocaleString("pl-PL")}%` };
  }
  return null;
}

/** Najnowsza cena zakupu z każdej aktywnej hurtowni (obowiazujeOd ≤ teraz; remis → nowszy wpis). */
export function aktualneZakupy(ceny: WierszCeny[], teraz = new Date()): WierszCeny[] {
  const m = new Map<string, WierszCeny>();
  for (const c of ceny) {
    if (!c.hurtowniaId || c.hurtowniaAktywna === false || c.zakupNetto == null || c.obowiazujeOd > teraz) continue;
    const b = m.get(c.hurtowniaId);
    if (!b || nowszy(c, b)) m.set(c.hurtowniaId, c);
  }
  return [...m.values()];
}

export type CenaSprzedazy =
  | { brutto: number; netto: number | null; zakupNetto: number | null; marza: Marza | null; vatProc: number | null; zrodlo: string; opis: string; demo: boolean }
  | { brutto: null; zakupNetto: number | null; zrodlo: string | null; powod: string; demo: boolean };

const groszeD = (v: Dec) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
/** Zaokrąglenie do grosza, dokładnie (Decimal, ROUND_HALF_UP): 1,005 → 1,01. */
export const doGrosza = (v: number) => groszeD(D(v)).toNumber();
/** a − b dokładnie, do grosza (np. marża kwotowo). */
export const roznicaDoGrosza = (a: number, b: number) => groszeD(D(a).minus(b)).toNumber();
/** Σ ilość × cena dokładnie, zaokrąglone raz – do grosza. */
export const sumaIloczynow = (p: { ilosc: number; cena: number }[]) => groszeD(p.reduce((s, x) => s.plus(D(x.ilosc).times(x.cena)), D(0))).toNumber();

export function cenaSprzedazy(a: { ceny: WierszCeny[]; reguly: WierszMarzy[]; produkt: ProduktDoCeny; vatProc: number | null; teraz?: Date }): CenaSprzedazy {
  const teraz = a.teraz ?? new Date();
  const zakupy = aktualneZakupy(a.ceny, teraz);
  if (zakupy.length) {
    const najtanszy = zakupy.reduce((x, y) => (y.zakupNetto! < x.zakupNetto! ? y : x));
    const zakup = najtanszy.zakupNetto!;
    const marza = wybierzMarze(a.reguly, a.produkt, teraz);
    const demo = !!najtanszy.demo;
    if (!marza) return { brutto: null, zakupNetto: zakup, zrodlo: najtanszy.zrodlo, powod: "Brak reguły marży – wycena po kontakcie.", demo };
    if (a.vatProc == null) return { brutto: null, zakupNetto: zakup, zrodlo: najtanszy.zrodlo, powod: "Brak stawki VAT w konfiguracji – wycena po kontakcie.", demo };
    // Bez podwójnego zaokrąglenia: brutto liczone z niezaokrąglonego netto.
    const nettoD = D(zakup).times(D(100).plus(marza.proc)).div(100);
    const bruttoD = nettoD.times(D(100).plus(a.vatProc)).div(100);
    const netto = groszeD(nettoD).toNumber();
    const brutto = groszeD(bruttoD).toNumber();
    return { brutto, netto, zakupNetto: zakup, marza, vatProc: a.vatProc, zrodlo: najtanszy.zrodlo, opis: `${najtanszy.zrodlo}: zakup netto + ${marza.opis} + VAT ${a.vatProc}%`, demo };
  }
  let reczna: WierszCeny | null = null;
  for (const c of a.ceny) {
    if (c.hurtowniaId || c.sprzedazBrutto == null || c.obowiazujeOd > teraz) continue;
    if (!reczna || nowszy(c, reczna)) reczna = c;
  }
  if (reczna) return { brutto: reczna.sprzedazBrutto!, netto: null, zakupNetto: null, marza: null, vatProc: null, zrodlo: reczna.zrodlo, opis: `${reczna.zrodlo} (cena z panelu)`, demo: !!reczna.demo };
  return { brutto: null, zakupNetto: null, zrodlo: null, powod: "Brak cennika hurtowni i ceny z panelu – wycena po kontakcie.", demo: false };
}

export const KLUCZ_VAT = "ceny.stawka_vat_proc";

/** Stawka VAT z Konfiguracja: { proc: number | null }. Brak wpisu albo zła wartość = null (do ustalenia). */
export function vatZKonfiguracji(wartosc: unknown): number | null {
  const v = (wartosc as { proc?: unknown } | null | undefined)?.proc;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100 ? v : null;
}

const zlDokladnie = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** Kwota z groszami (ceny zakupu bywają z dokładnością do 0,0001 zł). Brak = „do weryfikacji”. */
export const kwotaDokladna = (v: number | null | undefined, gdyBrak = "do weryfikacji") => (v == null || Number.isNaN(v) ? gdyBrak : zlDokladnie.format(v));
