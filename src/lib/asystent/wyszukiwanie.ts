/**
 * Wyszukiwanie w bazie wiedzy asystenta: ważone dopasowanie rdzeni słów (BM25 w uproszczeniu)
 * z progiem pokrycia pytania. Gdy pytanie nie pasuje do bazy – brak wyników, a asystent odmawia
 * („nie mam tego w zweryfikowanych danych – do weryfikacji”). Lepiej odmówić niż odpowiedzieć obok.
 */
import type { Fragment } from "./baza";
import { rdzenie } from "./tekst";

export interface Trafienie { fragment: Fragment; wynik: number; pokrycie: number }

interface Indeks {
  fragmenty: Fragment[];
  /** Dla każdego fragmentu: rdzeń → ważona liczba wystąpień. */
  tf: Map<string, number>[];
  dlugosci: number[];
  sredniaDlugosc: number;
  /** Liczba fragmentów zawierających rdzeń. */
  df: Map<string, number>;
}

const WAGA_TYTULU = 3;
const WAGA_SLOW = 2;

export function zbudujIndeks(fragmenty: Fragment[]): Indeks {
  const tf: Map<string, number>[] = [];
  const dlugosci: number[] = [];
  const df = new Map<string, number>();
  for (const f of fragmenty) {
    const m = new Map<string, number>();
    const dodaj = (tekst: string, waga: number) => { for (const r of rdzenie(tekst)) m.set(r, (m.get(r) ?? 0) + waga); };
    dodaj(f.tytul, WAGA_TYTULU);
    dodaj(f.slowa.join(" "), WAGA_SLOW);
    dodaj(f.tekst, 1);
    tf.push(m);
    dlugosci.push([...m.values()].reduce((a, b) => a + b, 0));
    for (const r of m.keys()) df.set(r, (df.get(r) ?? 0) + 1);
  }
  const sredniaDlugosc = dlugosci.reduce((a, b) => a + b, 0) / Math.max(1, dlugosci.length);
  return { fragmenty, tf, dlugosci, sredniaDlugosc, df };
}

/** Minimalny udział słów pytania (rdzeni spoza liczb), które muszą wystąpić we fragmencie. */
export const PROG_POKRYCIA = 0.6;

/** Próg pokrycia, gdy pytanie zawiera słowo nieobecne w całej bazie. */
export const PROG_POKRYCIA_Z_NIEZNANYM = 0.75;

export function wyszukaj(indeks: Indeks, pytanie: string, o: { limit?: number; progPokrycia?: number } = {}): Trafienie[] {
  const limit = o.limit ?? 5;
  const prog = o.progPokrycia ?? PROG_POKRYCIA;
  const zapytanie = [...new Set(rdzenie(pytanie))];
  const znaczace = zapytanie.filter((r) => !/^\d+$/.test(r));
  if (znaczace.length === 0) return [];
  // Słowa nieznane bazie też liczą się do pokrycia, a jeśli pytanie zawiera słowo, którego baza w ogóle nie zna
  // (np. „fotowoltaika”), wymagamy wyższego pokrycia – pytanie najpewniej dotyczy czegoś spoza bazy.
  const nieznane = znaczace.filter((r) => !indeks.df.has(r)).length;
  const progEfektywny = nieznane > 0 ? Math.max(prog, PROG_POKRYCIA_Z_NIEZNANYM) : prog;
  const N = indeks.fragmenty.length;
  const k1 = 1.2, b = 0.75;
  const wyniki: Trafienie[] = [];
  indeks.fragmenty.forEach((f, i) => {
    const m = indeks.tf[i];
    let wynik = 0, trafione = 0;
    for (const r of zapytanie) {
      const c = m.get(r);
      if (!c) continue;
      if (!/^\d+$/.test(r)) trafione++;
      const df = indeks.df.get(r) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      wynik += idf * ((c * (k1 + 1)) / (c + k1 * (1 - b + (b * indeks.dlugosci[i]) / indeks.sredniaDlugosc)));
    }
    const pokrycie = trafione / znaczace.length;
    // Pytanie z jednym znaczącym słowem („pogoda?”) musi trafić w tytuł lub słowa kluczowe, nie tylko w treść.
    if (znaczace.length === 1 && (m.get(znaczace[0]) ?? 0) < WAGA_SLOW) return;
    if (wynik > 0 && pokrycie >= progEfektywny) wyniki.push({ fragment: f, wynik, pokrycie });
  });
  wyniki.sort((a, b2) => b2.wynik * (0.5 + b2.pokrycie) - a.wynik * (0.5 + a.pokrycie));
  // Odcinamy słabe trafienia względem najlepszego, żeby nie dokładać fragmentów „przy okazji”.
  const najlepszy = wyniki[0]?.wynik ?? 0;
  return wyniki.filter((w) => w.wynik >= najlepszy * 0.35).slice(0, limit);
}
