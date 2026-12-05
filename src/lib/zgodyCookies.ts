/**
 * Zgody cookies (sekcja 17): niezbędne (zawsze) / statystyczne / marketingowe – opcjonalne domyślnie odrzucone.
 * Wybór zapisany w ciasteczku pcm_cookies w formacie „v1.s0.m0”. Brak albo niepoprawne ciasteczko = brak zgód.
 */

export const NAZWA_CIASTKA_ZGOD = "pcm_cookies";
export const WERSJA_ZGOD = 1;
/** Zdarzenie okna po zapisaniu wyboru w banerze (np. analityka startuje od razu po zgodzie). */
export const ZDARZENIE_ZGOD = "pcm:zgody-cookies";

export interface ZgodyCookies {
  statystyczne: boolean;
  marketingowe: boolean;
}

export const BRAK_ZGOD: ZgodyCookies = { statystyczne: false, marketingowe: false };

export function odczytajZgody(wartosc: string | null | undefined): ZgodyCookies | null {
  const m = /^v(\d+)\.s([01])\.m([01])$/.exec(wartosc ?? "");
  if (!m || Number(m[1]) !== WERSJA_ZGOD) return null;
  return { statystyczne: m[2] === "1", marketingowe: m[3] === "1" };
}

export const zapiszZgody = (z: ZgodyCookies) => `v${WERSJA_ZGOD}.s${z.statystyczne ? 1 : 0}.m${z.marketingowe ? 1 : 0}`;

/** Pomiar wyświetleń i kliknięć reklam (zbiorczy, bez identyfikatorów) – tylko po zgodzie na cookies statystyczne. */
export const moznaMierzyc = (wartosc: string | null | undefined) => odczytajZgody(wartosc)?.statystyczne === true;

/** Wartość ciasteczka z nagłówka Cookie (dla tras API bez next/headers). */
export function ciasteczkoZNaglowka(naglowek: string | null, nazwa = NAZWA_CIASTKA_ZGOD): string | null {
  for (const c of (naglowek ?? "").split(";")) {
    const [k, ...v] = c.trim().split("=");
    if (k === nazwa) return v.join("=");
  }
  return null;
}
