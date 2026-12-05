/**
 * Parser cenników hurtowni w CSV (RFC 4180) z polskimi formatami:
 * separator „;”, „,” albo tabulator (wykrywany), przecinek dziesiętny, BOM UTF-8, kodowanie Windows-1250 (CP1250).
 * Bez zależności zewnętrznych – czysty TypeScript, działa po stronie serwera i w testach.
 */

export type Kodowanie = "utf-8" | "windows-1250";
export type Separator = ";" | "," | "\t";

export interface WynikDekodowania { tekst: string; kodowanie: Kodowanie; bom: boolean }

/**
 * Bajty pliku → tekst. „auto”: BOM UTF-8 albo poprawny UTF-8 → UTF-8; w przeciwnym razie Windows-1250
 * (domyślne kodowanie eksportów z polskiego Excela i wielu systemów ERP).
 */
export function dekoduj(bajty: Uint8Array, kodowanie: "auto" | Kodowanie = "auto"): WynikDekodowania {
  const bom = bajty.length >= 3 && bajty[0] === 0xef && bajty[1] === 0xbb && bajty[2] === 0xbf;
  const tresc = bom ? bajty.subarray(3) : bajty;
  if (kodowanie === "windows-1250") return { tekst: new TextDecoder("windows-1250").decode(tresc), kodowanie, bom };
  if (kodowanie === "utf-8" || bom) return { tekst: new TextDecoder("utf-8").decode(tresc), kodowanie: "utf-8", bom };
  try {
    return { tekst: new TextDecoder("utf-8", { fatal: true }).decode(tresc), kodowanie: "utf-8", bom };
  } catch {
    return { tekst: new TextDecoder("windows-1250").decode(tresc), kodowanie: "windows-1250", bom };
  }
}

/** Liczy wystąpienia znaku poza cudzysłowami w pierwszych liniach (do wykrycia separatora). */
function policzPozaCudzyslowem(tekst: string, znak: string, maksLinii = 10): number[] {
  const wynik: number[] = [];
  let w = false, n = 0;
  for (let i = 0; i < tekst.length && wynik.length < maksLinii; i++) {
    const c = tekst[i];
    if (c === '"') w = !w;
    else if (!w && c === znak) n++;
    else if (!w && c === "\n") { wynik.push(n); n = 0; }
  }
  if (wynik.length < maksLinii && n > 0) wynik.push(n);
  return wynik;
}

/** Separator, który występuje w każdej z pierwszych linii tyle samo razy (i najczęściej). Domyślnie „;”. */
export function wykryjSeparator(tekst: string): Separator {
  let najlepszy: Separator = ";", wynik = 0;
  for (const s of [";", "\t", ","] as Separator[]) {
    const l = policzPozaCudzyslowem(tekst, s);
    if (!l.length || l[0] === 0) continue;
    const staly = l.every((x) => x === l[0]);
    const ocena = (staly ? 1000 : 0) + l[0];
    if (ocena > wynik) { wynik = ocena; najlepszy = s; }
  }
  return najlepszy;
}

export interface Rekord { /** numer linii pliku, w której zaczyna się rekord (od 1) */ l: number; k: string[] }
export interface WynikParsowania { rekordy: Rekord[]; bledy: { l: number; powod: string }[] }

/**
 * RFC 4180: pola w cudzysłowach mogą zawierać separator, znak nowej linii i podwójny cudzysłów ("").
 * Akceptuje CRLF, LF i CR. Puste linie są pomijane. Niezamknięty cudzysłów = błąd z numerem linii.
 */
export function parsujCsv(tekst: string, separator: Separator): WynikParsowania {
  const rekordy: Rekord[] = [];
  const bledy: { l: number; powod: string }[] = [];
  let pole = "", wiersz: string[] = [], wCudzyslowie = false, poCudzyslowie = false;
  let linia = 1, start = 1;
  const zamknijWiersz = () => {
    wiersz.push(pole);
    if (!(wiersz.length === 1 && wiersz[0] === "")) rekordy.push({ l: start, k: wiersz });
    wiersz = []; pole = ""; poCudzyslowie = false;
  };
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (wCudzyslowie) {
      if (c === '"') {
        if (tekst[i + 1] === '"') { pole += '"'; i++; }
        else { wCudzyslowie = false; poCudzyslowie = true; }
      } else {
        if (c === "\n" || (c === "\r" && tekst[i + 1] !== "\n")) linia++;
        pole += c;
      }
      continue;
    }
    if (c === '"' && pole === "" && !poCudzyslowie) { wCudzyslowie = true; continue; }
    if (c === separator) { wiersz.push(pole); pole = ""; poCudzyslowie = false; continue; }
    if (c === "\r" || c === "\n") {
      if (c === "\r" && tekst[i + 1] === "\n") i++;
      zamknijWiersz();
      linia++; start = linia;
      continue;
    }
    // Tekst po zamykającym cudzysłowie (np. "abc"x) – tolerujemy, dopisując go do pola.
    pole += c;
  }
  if (wCudzyslowie) bledy.push({ l: start, powod: "Niezamknięty cudzysłów – rekord do końca pliku pominięty." });
  else if (pole !== "" || wiersz.length) zamknijWiersz();
  return { rekordy, bledy };
}

export type Dziesietny = "auto" | "," | ".";

/**
 * Kwota z cennika: „1 234,56”, „1.234,56”, „1234.56”, „1 234,56 zł”, „PLN 99,9”. null = nie da się odczytać.
 * Przy „auto”: gdy są oba znaki, dziesiętny jest ostatni; jeden przecinek = dziesiętny; kilka kropek = tysiące.
 */
export function parsujLiczbe(wejscie: string, dziesietny: Dziesietny = "auto"): number | null {
  let s = wejscie.replace(/[\s  ]/g, "").replace(/(zł|zl|pln)/gi, "");
  if (!s) return null;
  if (!/^-?[\d.,]+$/.test(s)) return null;
  let dz: "," | "." | null = null;
  if (dziesietny !== "auto") dz = dziesietny;
  else {
    const p = s.lastIndexOf(","), k = s.lastIndexOf(".");
    if (p >= 0 && k >= 0) dz = p > k ? "," : ".";
    else if (p >= 0) dz = s.indexOf(",") === p ? "," : null;
    else if (k >= 0) dz = s.indexOf(".") === k ? "." : null;
  }
  const tys = dz === "," ? "." : ",";
  s = s.split(tys).join("");
  if (dz) {
    if (s.split(dz).length > 2) return null;
    s = s.replace(dz, ".");
  } else s = s.replace(/[.,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** GTIN (EAN-8, UPC-12, EAN-13, GTIN-14): same cyfry i poprawna cyfra kontrolna. */
export function poprawnyEan(ean: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(ean)) return false;
  const c = [...ean].map(Number);
  const kontrolna = c.pop()!;
  const suma = c.reverse().reduce((a, x, i) => a + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (suma % 10)) % 10 === kontrolna;
}

/** EAN z cennika: bez spacji; Excel potrafi zapisać go jako „5,90123E+12” – takiego nie zgadujemy (null). */
export const normalizujEan = (v: string): string => v.replace(/[\s ]/g, "");

/** Kod producenta do porównań: wielkie litery, bez spacji, myślników, kropek i ukośników. */
export const normalizujKod = (v: string): string => v.normalize("NFC").toUpperCase().replace(/[\s \-./_]/g, "");
