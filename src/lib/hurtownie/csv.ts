/**
 * Parser cenników hurtowni w CSV (RFC 4180) z polskimi formatami:
 * separator „;”, „,” albo tabulator (wykrywany), przecinek dziesiętny, BOM UTF-8, kodowanie Windows-1250 (CP1250).
 * Bez zależności zewnętrznych – czysty TypeScript, działa po stronie serwera i w testach.
 */

export type Kodowanie = "utf-8" | "windows-1250";
export type Separator = ";" | "," | "\t";

export interface WynikDekodowania { tekst: string; kodowanie: Kodowanie | "utf-16le" | "utf-16be"; bom: boolean }

/** BOM UTF-16 (Excel: „Tekst Unicode”): FF FE = little endian, FE FF = big endian. */
export function bomUtf16(bajty: Uint8Array): "utf-16le" | "utf-16be" | null {
  if (bajty.length < 2) return null;
  if (bajty[0] === 0xff && bajty[1] === 0xfe) return "utf-16le";
  if (bajty[0] === 0xfe && bajty[1] === 0xff) return "utf-16be";
  return null;
}

/**
 * Bajty pliku → tekst. BOM UTF-16 (LE/BE) ma pierwszeństwo – inaczej plik byłby nieczytelny niezależnie od profilu.
 * „auto”: BOM UTF-8 albo poprawny UTF-8 → UTF-8; w przeciwnym razie Windows-1250
 * (domyślne kodowanie eksportów z polskiego Excela i wielu systemów ERP).
 */
export function dekoduj(bajty: Uint8Array, kodowanie: "auto" | Kodowanie = "auto"): WynikDekodowania {
  const u16 = bomUtf16(bajty);
  if (u16) return { tekst: new TextDecoder(u16).decode(bajty.subarray(2)), kodowanie: u16, bom: true };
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

export const NIEJEDNOZNACZNA_LICZBA = "Niejednoznaczny zapis liczby – ustaw znak dziesiętny w profilu importu";

const oczyscLiczbe = (wejscie: string) => wejscie.replace(/[\s\u00a0\u202f]/g, "").replace(/(zł|zl|pln)/gi, "");

/**
 * „auto” nie rozstrzyga zapisu z jednym separatorem i dokładnie trzema cyframi po nim, np. „1.234” albo „12,500”
 * (tysiące czy część dziesiętna?). Nie zgadujemy – trzeba ustawić znak dziesiętny w profilu.
 * Wyjątek: część całkowita „0” albo dłuższa niż 3 cyfry – to nie może być grupa tysięcy.
 */
export function niejednoznacznaLiczba(wejscie: string, dziesietny: Dziesietny = "auto"): boolean {
  if (dziesietny !== "auto") return false;
  const m = /^-?(\d+)[.,](\d{3})$/.exec(oczyscLiczbe(wejscie));
  return !!m && m[1].length <= 3 && !/^0+$/.test(m[1]);
}

/**
 * Kwota z cennika: „1 234,56”, „1.234,56”, „1234.56”, „1 234,56 zł”, „PLN 99,9”. null = nie da się odczytać.
 * Przy „auto”: gdy są oba znaki, dziesiętny jest ostatni; jeden przecinek = dziesiętny; kilka kropek = tysiące;
 * jeden separator i dokładnie 3 cyfry po nim = niejednoznaczne (null, zob. niejednoznacznaLiczba).
 */
export function parsujLiczbe(wejscie: string, dziesietny: Dziesietny = "auto"): number | null {
  let s = oczyscLiczbe(wejscie);
  if (!s) return null;
  if (!/^-?[\d.,]+$/.test(s)) return null;
  if (niejednoznacznaLiczba(s, dziesietny)) return null;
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

/** EAN bez spacji – tak, jak wpisano (do walidacji i wyświetlania). */
export const oczyscEan = (v: string): string => v.replace(/[\s\u00a0]/g, "");

/**
 * EAN z cennika → GTIN-14 (zera z lewej), żeby EAN-8/UPC-12/EAN-13/GTIN-14 tego samego towaru się zgadzały.
 * Wartość o złej długości zostaje bez dopełnienia (walidacja ją odrzuci). „5,90123E+12” z Excela nie zgadujemy.
 */
export const normalizujEan = (v: string): string => {
  const s = oczyscEan(v);
  return /^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(s) ? s.padStart(14, "0") : s;
};

/** Zapisy tego samego GTIN-14 o długościach 8/12/13/14 (do wyszukania w bazie wpisów sprzed normalizacji). */
export function wariantyEan(gtin14: string): string[] {
  if (!/^\d{14}$/.test(gtin14)) return [gtin14];
  return [8, 12, 13, 14].filter((n) => /^0*$/.test(gtin14.slice(0, 14 - n))).map((n) => gtin14.slice(14 - n));
}

/** Kod producenta do porównań: wielkie litery, bez spacji, myślników, kropek i ukośników. */
export const normalizujKod = (v: string): string => v.normalize("NFC").toUpperCase().replace(/[\s \-./_]/g, "");
