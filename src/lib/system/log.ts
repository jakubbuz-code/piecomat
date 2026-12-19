import { randomUUID } from "node:crypto";

/**
 * Logi serwera w formacie JSON (jedna linia = jeden wpis, stdout → `docker compose logs aplikacja`).
 * Bez danych osobowych: zamiast adresu żądania – wzorzec trasy (np. /strefa-klienta/[token]), komunikat błędu oczyszczony
 * z adresów e-mail, numerów telefonów, tokenów i fragmentów zapytań SQL z wartościami.
 */

export type Poziom = "info" | "ostrzezenie" | "blad";

const ID_ZADANIA = /^[A-Za-z0-9._-]{8,80}$/;

/** Identyfikator żądania: z nagłówka X-Request-Id ustawianego przez nginx ($request_id), inaczej losowy. */
export function idZadania(naglowek: string | string[] | null | undefined): string {
  const v = Array.isArray(naglowek) ? naglowek[0] : naglowek;
  return v && ID_ZADANIA.test(v) ? v : randomUUID();
}

/** Usuwa z tekstu dane, które mogą identyfikować osobę albo dawać dostęp (e-mail, telefon, tokeny, IP, query string). */
export function oczyscKomunikat(tekst: string, maks = 500): string {
  return tekst
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .replace(/[^\s@<>"'()]+@[^\s@<>"'()]+\.[A-Za-z]{2,}/g, "[e-mail]")
    .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "[autoryzacja]")
    .replace(/(?<=\S)\?[^\s"'<>]+/g, "?[parametry]")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[ip]")
    .replace(/(?:\+|\b00)?\d[\d\s-]{7,}\d\b/g, "[liczba]")
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "[token]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maks);
}

/** Trasa do logu: wzorzec trasy Next.js (bez wartości), a gdy go brak – sama ścieżka z parametrami zamaskowanymi. */
export function trasaDoLogu(wzorzec: string | null | undefined, sciezka: string | null | undefined): string | null {
  if (wzorzec) return wzorzec.slice(0, 200);
  if (!sciezka) return null;
  const bezZapytania = sciezka.split("?")[0];
  return bezZapytania
    .split("/")
    .map((s) => (/^[A-Za-z0-9_-]{16,}$/.test(s) || /\d{3,}/.test(s) || s.includes("@") ? "[param]" : s))
    .join("/")
    .slice(0, 200);
}

export interface OpisBledu { rodzaj: string; komunikat: string; skrot: string | null }

/** Pierwsza niepusta linia tekstu (wielolinijkowe komunikaty bywają zrzutami zapytań z danymi). */
export const pierwszaLinia = (t: string) => (t.split(/\r?\n/).find((l) => l.trim()) ?? "").trim();

/**
 * Opis błędu do logu i tabeli BladSerwera: zawsze tylko pierwsza linia komunikatu. Błędy Prisma (PrismaClient*)
 * zawierają w treści zapytanie i wartości – zapisujemy tylko nazwę, kod i pierwszą linię.
 */
export function opiszBlad(e: unknown): OpisBledu {
  if (e instanceof Error) {
    const d = (e as unknown as { digest?: unknown }).digest;
    const skrot = typeof d === "string" ? d.slice(0, 64) : null;
    const rodzaj = (e.name || "Error").slice(0, 80);
    if (/^PrismaClient/.test(rodzaj) || /^PrismaClient/.test(e.constructor?.name ?? "")) {
      const kod = (e as unknown as { code?: unknown }).code;
      const linia = pierwszaLinia(e.message || "");
      return { rodzaj, komunikat: oczyscKomunikat([typeof kod === "string" ? `[${kod}]` : null, linia].filter(Boolean).join(" "), 300), skrot };
    }
    return { rodzaj, komunikat: oczyscKomunikat(pierwszaLinia(e.message || "")), skrot };
  }
  return { rodzaj: typeof e, komunikat: oczyscKomunikat(pierwszaLinia(String(e))), skrot: null };
}

/** Linia JSON do logu. `dane` przechodzą przez oczyszczanie, jeśli są tekstem. */
export function wpisLogu(poziom: Poziom, zdarzenie: string, dane: Record<string, unknown> = {}, teraz = new Date()): string {
  const czyste: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(dane)) czyste[k] = typeof v === "string" ? oczyscKomunikat(v, 1000) : v;
  return JSON.stringify({ czas: teraz.toISOString(), poziom, zdarzenie, ...czyste });
}

export function loguj(poziom: Poziom, zdarzenie: string, dane: Record<string, unknown> = {}) {
  const linia = wpisLogu(poziom, zdarzenie, dane);
  if (poziom === "blad") console.error(linia);
  else console.log(linia);
}
