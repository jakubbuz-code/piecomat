import type { EtapSciezki } from "@/lib/sciezka/lejek";
import { moznaMierzyc } from "@/lib/zgodyCookies";

/**
 * Analityka strony (etap 16): działa wyłącznie po zgodzie na cookies statystyczne z banera (sekcja 17)
 * i tylko gdy właściciel wybierze dostawcę w zmiennej ANALITYKA_DOSTAWCA. Domyślnie „brak” = nic nie jest mierzone.
 *
 * Dostawcy:
 * - „brak” – wyłączona (domyślnie, także przy pustej lub nieznanej wartości),
 * - „dziennik” – tylko w przeglądarce: zdarzenia trafiają do window.pcmAnalityka i konsoli (sprawdzenie wdrożenia,
 *   testy e2e). Nic nie jest wysyłane na zewnątrz.
 * Zewnętrznego dostawcy (skrypt, klucz) dodamy po decyzji właściciela – jako kolejny adapter poniżej.
 *
 * Zdarzenia lejka są te same co w raporcie ścieżki (src/lib/sciezka): START_DOBORU → WYNIK → ZAPYTANIE
 * (PRZYJETE i MONTAZ zapisuje tylko serwer). Do tego odsłona strony. Bez danych osobowych: adres strony bez
 * parametrów zapytania (kod pocztowy, tokeny) i z zamaskowanymi tokenami w ścieżce.
 */
export const DOSTAWCY_ANALITYKI = ["brak", "dziennik"] as const;
export type DostawcaAnalityki = (typeof DOSTAWCY_ANALITYKI)[number];

/** Etapy lejka zgłaszane z przeglądarki do analityki (zgodne z ETAPY_SCIEZKI). */
export const ETAPY_ANALITYKI = ["START_DOBORU", "WYNIK", "ZAPYTANIE"] as const satisfies readonly EtapSciezki[];
export type EtapAnalityki = (typeof ETAPY_ANALITYKI)[number];

export type ZdarzenieAnalityki =
  | { nazwa: "odslona"; sciezka: string }
  | { nazwa: EtapAnalityki; kategoria?: string | null; wojewodztwo?: string | null };

export function dostawcaAnalityki(wartosc: string | undefined | null): DostawcaAnalityki {
  const w = (wartosc ?? "").trim().toLowerCase();
  return (DOSTAWCY_ANALITYKI as readonly string[]).includes(w) ? (w as DostawcaAnalityki) : "brak";
}

/** Ścieżki z tokenem w adresie (link z e-maila) – token nigdy nie trafia do analityki. */
const TOKENY_W_SCIEZCE = [/^(\/strefa-klienta\/)[^/]+/, /^(\/konto\/aktywuj\/)[^/]+/];

/** Adres strony do analityki: bez parametrów i kotwicy, tokeny zamaskowane, długość ograniczona. */
export function bezpiecznaSciezka(adres: string): string {
  let s = adres.split(/[?#]/)[0] || "/";
  for (const wzor of TOKENY_W_SCIEZCE) s = s.replace(wzor, "$1[token]");
  return s.slice(0, 200);
}

const tekst = (v: string | null | undefined) => (v ? v.replace(/[^\p{L}0-9 _-]/gu, "").slice(0, 60) || null : null);

/** Zdarzenie gotowe do wysłania (oczyszczone) albo null, gdy niepoprawne. */
export function oczyscZdarzenie(z: ZdarzenieAnalityki): ZdarzenieAnalityki | null {
  if (z.nazwa === "odslona") return { nazwa: "odslona", sciezka: bezpiecznaSciezka(z.sciezka) };
  if (!(ETAPY_ANALITYKI as readonly string[]).includes(z.nazwa)) return null;
  return { nazwa: z.nazwa, kategoria: tekst(z.kategoria), wojewodztwo: tekst(z.wojewodztwo) };
}

export interface AdapterAnalityki {
  nazwa: DostawcaAnalityki;
  wyslij(z: ZdarzenieAnalityki): void;
}

type OknoZAnalityka = { pcmAnalityka?: ZdarzenieAnalityki[] };

export function adapterAnalityki(dostawca: DostawcaAnalityki, okno?: OknoZAnalityka): AdapterAnalityki {
  if (dostawca === "dziennik") {
    return {
      nazwa: "dziennik",
      wyslij(z) {
        if (!okno) return;
        (okno.pcmAnalityka ??= []).push(z);
        console.debug("[analityka]", z);
      },
    };
  }
  return { nazwa: "brak", wyslij() {} };
}

/**
 * Wysyła zdarzenie przez adapter wyłącznie po zgodzie statystycznej (ciasteczko pcm_cookies).
 * Zwraca true, gdy zdarzenie zostało przekazane dostawcy.
 */
export function zglos(z: ZdarzenieAnalityki, o: { ciasteczkoZgod: string | null; adapter: AdapterAnalityki }): boolean {
  if (o.adapter.nazwa === "brak" || !moznaMierzyc(o.ciasteczkoZgod)) return false;
  const czyste = oczyscZdarzenie(z);
  if (!czyste) return false;
  o.adapter.wyslij(czyste);
  return true;
}
