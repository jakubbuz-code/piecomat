/**
 * Cena sprzedaży produktu (sekcja 6 specyfikacji). Kolejność źródeł:
 *  1. cennik hurtowni (najniższa aktualna cena zakupu netto spośród hurtowni) + reguła marży + stawka VAT z Konfiguracja;
 *     brak reguły marży albo stawki VAT → „wycena po kontakcie” (nie przechodzimy do źródła 2, bo cennik hurtowni jest);
 *  2. gdy brak cennika hurtowni: cena wpisana w panelu (średnia rynkowa + 5%, zaokrąglona w górę do 10 zł);
 *  3. brak obu → „wycena po kontakcie”.
 * Marże i VAT nie mają wartości domyślnych – nic nie jest wymyślane.
 */

export type Zakres = "GLOBALNA" | "KATEGORIA" | "PRODUCENT" | "PRODUKT";

export interface WierszCeny {
  zakupNetto: number | null;
  sprzedazBrutto: number | null;
  zrodlo: string;
  hurtowniaId: string | null;
  obowiazujeOd: Date;
}

export interface WierszMarzy {
  zakres: Zakres;
  kategoriaId: string | null;
  producentId: string | null;
  produktId: string | null;
  /** null = reguła wyłączona dla tego zakresu */
  marzaProc: number | null;
  obowiazujeOd: Date;
}

export interface ProduktDoCeny { id: string; kategoriaId: string; kategoriaRodzicId?: string | null; producentId: string }

export interface Marza { proc: number; zakres: Zakres; opis: string }

const ETYKIETY_ZAKRESU: Record<Zakres, string> = { PRODUKT: "marża produktu", PRODUCENT: "marża producenta", KATEGORIA: "marża kategorii", GLOBALNA: "marża globalna" };
export { ETYKIETY_ZAKRESU };

const celReguly = (r: WierszMarzy) => r.produktId ?? r.producentId ?? r.kategoriaId ?? "*";

/** Obowiązująca reguła dla zakresu i celu: najnowszy wiersz z obowiazujeOd ≤ teraz (może wyłączać – marzaProc null). */
function aktualna(reguly: WierszMarzy[], zakres: Zakres, cel: string, teraz: Date): WierszMarzy | null {
  let w: WierszMarzy | null = null;
  for (const r of reguly) {
    if (r.zakres !== zakres || celReguly(r) !== cel || r.obowiazujeOd > teraz) continue;
    if (!w || r.obowiazujeOd > w.obowiazujeOd) w = r;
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

/** Najnowsza cena zakupu z każdej hurtowni (obowiazujeOd ≤ teraz). */
export function aktualneZakupy(ceny: WierszCeny[], teraz = new Date()): WierszCeny[] {
  const m = new Map<string, WierszCeny>();
  for (const c of ceny) {
    if (!c.hurtowniaId || c.zakupNetto == null || c.obowiazujeOd > teraz) continue;
    const b = m.get(c.hurtowniaId);
    if (!b || c.obowiazujeOd > b.obowiazujeOd) m.set(c.hurtowniaId, c);
  }
  return [...m.values()];
}

export type CenaSprzedazy =
  | { brutto: number; netto: number | null; zakupNetto: number | null; marza: Marza | null; vatProc: number | null; zrodlo: string; opis: string }
  | { brutto: null; zakupNetto: number | null; zrodlo: string | null; powod: string };

/** Zaokrąglenie do grosza (liczone w groszach, żeby uniknąć błędów zmiennoprzecinkowych). */
export const doGrosza = (v: number) => Math.round(v * 100 + Number.EPSILON) / 100;

export function cenaSprzedazy(a: { ceny: WierszCeny[]; reguly: WierszMarzy[]; produkt: ProduktDoCeny; vatProc: number | null; teraz?: Date }): CenaSprzedazy {
  const teraz = a.teraz ?? new Date();
  const zakupy = aktualneZakupy(a.ceny, teraz);
  if (zakupy.length) {
    const najtanszy = zakupy.reduce((x, y) => (y.zakupNetto! < x.zakupNetto! ? y : x));
    const zakup = najtanszy.zakupNetto!;
    const marza = wybierzMarze(a.reguly, a.produkt, teraz);
    if (!marza) return { brutto: null, zakupNetto: zakup, zrodlo: najtanszy.zrodlo, powod: "Brak reguły marży – wycena po kontakcie." };
    if (a.vatProc == null) return { brutto: null, zakupNetto: zakup, zrodlo: najtanszy.zrodlo, powod: "Brak stawki VAT w konfiguracji – wycena po kontakcie." };
    const netto = doGrosza(zakup * (1 + marza.proc / 100));
    const brutto = doGrosza(netto * (1 + a.vatProc / 100));
    return { brutto, netto, zakupNetto: zakup, marza, vatProc: a.vatProc, zrodlo: najtanszy.zrodlo, opis: `${najtanszy.zrodlo}: zakup netto + ${marza.opis} + VAT ${a.vatProc}%` };
  }
  let reczna: WierszCeny | null = null;
  for (const c of a.ceny) {
    if (c.hurtowniaId || c.sprzedazBrutto == null || c.obowiazujeOd > teraz) continue;
    if (!reczna || c.obowiazujeOd > reczna.obowiazujeOd) reczna = c;
  }
  if (reczna) return { brutto: reczna.sprzedazBrutto!, netto: null, zakupNetto: null, marza: null, vatProc: null, zrodlo: reczna.zrodlo, opis: `${reczna.zrodlo} (cena z panelu)` };
  return { brutto: null, zakupNetto: null, zrodlo: null, powod: "Brak cennika hurtowni i ceny z panelu – wycena po kontakcie." };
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
