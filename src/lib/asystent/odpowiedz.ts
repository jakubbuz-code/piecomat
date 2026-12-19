/**
 * Odpowiedź asystenta „Zapytaj o Czyste Powietrze i ogrzewanie”.
 *  (a) bez klucza API – najlepsze fragmenty bazy wiedzy z linkami,
 *  (b) z ANTHROPIC_API_KEY – odpowiedź modelu ułożona wyłącznie z tych fragmentów (RAG) i cytowania.
 * Gdy wyszukiwarka nic nie znajdzie – odmowa bez wywoływania modelu.
 * Treść pytań nie jest nigdzie zapisywana.
 */
import type { Fragment } from "./baza";
import { cytowania, ODMOWA, zapytajModel, type WynikModelu, type BladModelu } from "./model";
import { wyszukaj, type zbudujIndeks } from "./wyszukiwanie";
import type { Zrodlo } from "@/lib/tresci/zrodla";

export const MAKS_DLUGOSC_PYTANIA = 500;
export const OSTRZEZENIE = "Asystent może się mylić. Decyzję o dotacji podejmuje fundusz (WFOŚiGW), a parametry urządzenia potwierdza producent i instalator.";
export const PROPOZYCJA_KONTAKTU = "Możesz sprawdzić aktualne zasady na stronie programu albo zadać pytanie przez formularz – podpowiemy, gdzie szukać odpowiedzi.";

export interface CytowaneZrodlo {
  nr: number;
  tytul: string;
  /** Link do miejsca w Piecomacie (pytanie FAQ, sekcja poradnika, kalkulator). */
  url: string;
  /** Oficjalne źródła, na których opiera się ten fragment. */
  zewnetrzne: Zrodlo[];
  /** Wycinek fragmentu (tryb wyszukiwania). */
  wycinek?: string;
  demo?: boolean;
}

export interface OdpowiedzAsystenta {
  tryb: "wyszukiwanie" | "model";
  znaleziono: boolean;
  tekst: string;
  zrodla: CytowaneZrodlo[];
  ostrzezenie: string;
  /** Informacja techniczna dla użytkownika, np. „model niedostępny – pokazujemy fragmenty bazy”. */
  uwaga?: string;
}

/** Usuwa z pytania dane, które mogą być osobowe: e-maile, numery telefonów, długie ciągi cyfr (PESEL, numery kont). */
export function usunDaneOsobowe(s: string): string {
  return s
    .replace(/[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/g, "[usunięto e-mail]")
    .replace(/(?:\+?48[\s-]?)?(?:\d[\s-]?){9,}/g, "[usunięto numer]")
    .slice(0, MAKS_DLUGOSC_PYTANIA);
}

export function wycinek(tekst: string, maks = 420): string {
  const t = tekst.replace(/\s+\n/g, "\n").trim();
  if (t.length <= maks) return t;
  const ciecie = t.lastIndexOf(" ", maks);
  return `${t.slice(0, ciecie > 0 ? ciecie : maks)}…`;
}

const naZrodlo = (f: Fragment, nr: number, zWycinkiem: boolean): CytowaneZrodlo => ({
  nr, tytul: f.tytul, url: f.url, zewnetrzne: f.zrodla, demo: f.demo, ...(zWycinkiem ? { wycinek: wycinek(f.tekst) } : {}),
});

export const odmowa = (tryb: OdpowiedzAsystenta["tryb"]): OdpowiedzAsystenta => ({
  tryb, znaleziono: false, tekst: `${ODMOWA} ${PROPOZYCJA_KONTAKTU}`, zrodla: [], ostrzezenie: OSTRZEZENIE,
});

export function odpowiedzZWyszukiwania(fragmenty: Fragment[], uwaga?: string): OdpowiedzAsystenta {
  if (fragmenty.length === 0) return { ...odmowa("wyszukiwanie"), ...(uwaga ? { uwaga } : {}) };
  return {
    tryb: "wyszukiwanie",
    znaleziono: true,
    tekst: fragmenty.length === 1 ? "Oto, co mamy na ten temat w zweryfikowanych danych:" : "Oto najlepiej pasujące fragmenty z naszej zweryfikowanej bazy:",
    zrodla: fragmenty.map((f, i) => naZrodlo(f, i + 1, true)),
    ostrzezenie: OSTRZEZENIE,
    ...(uwaga ? { uwaga } : {}),
  };
}

export function odpowiedzZModelu(w: WynikModelu, fragmenty: Fragment[]): OdpowiedzAsystenta {
  if (w.tekst.includes(ODMOWA) || w.tekst.includes("Nie mam tego w zweryfikowanych danych")) return odmowa("model");
  const nr = cytowania(w.tekst, fragmenty.length);
  // Odpowiedź bez cytowań traktujemy ostrożnie: pokazujemy wszystkie fragmenty, z których mogła powstać.
  const uzyte = nr.length ? nr : fragmenty.map((_, i) => i + 1);
  return {
    tryb: "model",
    znaleziono: true,
    tekst: w.tekst,
    zrodla: uzyte.map((n) => naZrodlo(fragmenty[n - 1], n, false)),
    ostrzezenie: OSTRZEZENIE,
  };
}

export async function odpowiedz(
  pytanieSurowe: string,
  o: { indeks: ReturnType<typeof zbudujIndeks>; zModelem: boolean; model?: (p: string, f: Fragment[]) => Promise<WynikModelu | BladModelu> },
): Promise<OdpowiedzAsystenta> {
  const pytanie = usunDaneOsobowe(pytanieSurowe.trim());
  const trafienia = wyszukaj(o.indeks, pytanie, { limit: o.zModelem ? 6 : 3 });
  const fragmenty = trafienia.map((t) => t.fragment);
  if (fragmenty.length === 0) return odmowa(o.zModelem ? "model" : "wyszukiwanie");
  if (!o.zModelem) return odpowiedzZWyszukiwania(fragmenty);
  const w = await (o.model ?? ((p, f) => zapytajModel(p, f)))(pytanie, fragmenty);
  if (!w.ok) {
    console.warn(`Asystent: model niedostępny (${w.powod}) – odpowiedź z wyszukiwarki.`);
    return odpowiedzZWyszukiwania(fragmenty.slice(0, 3), "Model językowy jest chwilowo niedostępny – pokazujemy fragmenty bazy wiedzy.");
  }
  return odpowiedzZModelu(w, fragmenty);
}
