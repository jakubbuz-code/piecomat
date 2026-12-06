/**
 * Kody pocztowe → gmina / powiat / województwo (TERYT). Czyste funkcje: parser pliku importu i normalizacja kodu.
 *
 * Format pliku importu (CSV, separator „;” lub „,”, pierwszy wiersz = nagłówek, kodowanie UTF-8):
 *   kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo[;strefa_klimatyczna]
 *   32-020;1219054;Wieliczka;wielicki;małopolskie;
 * – teryt_gminy: 7 cyfr (WWPPGGR); województwo = 2 pierwsze cyfry, powiat = 4 pierwsze cyfry.
 * – strefa_klimatyczna: opcjonalna, tylko z normy (PN-EN 12831 / załącznik krajowy); puste = do weryfikacji.
 * Nie wpisujemy niczego z pamięci: dane pochodzą z pliku właściciela (Poczta Polska PNA + TERYT GUS).
 */

export interface Lokalizacja { kod: string; wojewodztwo: string; powiat: string; gmina: string; strefa: number | null; demo: boolean }

/** linia – numer linii w pliku (1 = nagłówek), do komunikatów błędów. */
export interface WierszKodu { kod: string; terytGminy: string; gmina: string; powiat: string; wojewodztwo: string; strefa: number | null; linia?: number }
export interface BladWiersza { wiersz: number; blad: string }

export const normalizujKod = (kod: string): string | null => {
  const k = kod.trim().replace(/\s+/g, "");
  if (/^\d{2}-\d{3}$/.test(k)) return k;
  if (/^\d{5}$/.test(k)) return `${k.slice(0, 2)}-${k.slice(2)}`;
  return null;
};

const NAGLOWEK = ["kod_pocztowy", "teryt_gminy", "gmina", "powiat", "wojewodztwo"];

export function parsujPlikKodow(tekst: string): { wiersze: WierszKodu[]; bledy: BladWiersza[] } {
  // Numery linii liczone z pustymi liniami włącznie – takie, jakie pokazuje edytor.
  const linie = tekst.replace(/^\uFEFF/, "").split(/\r?\n/).map((tresc, i) => ({ tresc, nr: i + 1 })).filter((l) => l.tresc.trim() !== "");
  const wiersze: WierszKodu[] = [];
  const bledy: BladWiersza[] = [];
  if (linie.length === 0) return { wiersze, bledy: [{ wiersz: 0, blad: "Pusty plik." }] };
  const sep = linie[0].tresc.includes(";") ? ";" : ",";
  const nagl = linie[0].tresc.split(sep).map((s) => s.trim().toLowerCase());
  if (NAGLOWEK.some((n, i) => nagl[i] !== n)) return { wiersze, bledy: [{ wiersz: linie[0].nr, blad: `Nagłówek musi zaczynać się od: ${NAGLOWEK.join(sep)}` }] };
  for (const { tresc: linia, nr } of linie.slice(1)) {
    const [kodS, teryt, gmina, powiat, woj, strefaS] = linia.split(sep).map((s) => (s ?? "").trim());
    const kod = normalizujKod(kodS ?? "");
    if (!kod) { bledy.push({ wiersz: nr, blad: `Niepoprawny kod pocztowy: „${kodS ?? ""}”.` }); continue; }
    if (!/^\d{7}$/.test(teryt ?? "")) { bledy.push({ wiersz: nr, blad: `TERYT gminy musi mieć 7 cyfr: „${teryt ?? ""}”.` }); continue; }
    if (!gmina || !powiat || !woj) { bledy.push({ wiersz: nr, blad: "Brak nazwy gminy, powiatu lub województwa." }); continue; }
    let strefa: number | null = null;
    if (strefaS) {
      const n = Number(strefaS);
      if (!Number.isInteger(n) || n < 1 || n > 5) { bledy.push({ wiersz: nr, blad: `Strefa klimatyczna poza zakresem I–V: „${strefaS}”.` }); continue; }
      strefa = n;
    }
    wiersze.push({ kod, terytGminy: teryt!, gmina, powiat, wojewodztwo: woj.toLowerCase(), strefa, linia: nr });
  }
  return { wiersze, bledy };
}

/** Kod pocztowy wskazany w pliku dla różnych gmin (TERYT) – nie zgadujemy, który jest właściwy. */
export interface KonfliktKodu { kod: string; teryty: string[]; linie: number[] }

/**
 * Konflikty w pliku: ten sam kod z różnymi TERYT gminy (kod obejmujący kilka gmin). Takiego kodu nie mapujemy –
 * lokalizacja = null, zapytanie trafia do kolejki ręcznej. Powtórzenia z tym samym TERYT nie są konfliktem.
 */
export function konfliktyKodow(wiersze: WierszKodu[]): { jednoznaczne: WierszKodu[]; konflikty: KonfliktKodu[] } {
  const wg = new Map<string, WierszKodu[]>();
  for (const w of wiersze) wg.set(w.kod, [...(wg.get(w.kod) ?? []), w]);
  const jednoznaczne: WierszKodu[] = [];
  const konflikty: KonfliktKodu[] = [];
  for (const [kod, lista] of wg) {
    const teryty = [...new Set(lista.map((w) => w.terytGminy))];
    if (teryty.length > 1) konflikty.push({ kod, teryty: teryty.sort(), linie: lista.map((w) => w.linia ?? 0) });
    else jednoznaczne.push(lista[lista.length - 1]);
  }
  return { jednoznaczne, konflikty };
}
