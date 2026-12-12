import { NAZWA_CIASTKA_ZGOD, ciasteczkoZNaglowka, moznaMierzyc } from "@/lib/zgodyCookies";
import { rozpoznajZdarzenie, type NazwaZdarzenia } from "@/lib/sciezka/lejek";
import { zbudujPierwszyDotyk, type PierwszyDotyk } from "./atrybucja";

/**
 * Zdarzenia lejka z przeglądarki – BEZ CIASTECZEK (12.12).
 *
 * API dla komponentów (UX, e-commerce, marka):
 *   import { zdarzenie } from "@/lib/analityka/zdarzenia";
 *   zdarzenie("przewodnik_start");
 *   zdarzenie("przewodnik_krok_2");                       // N = 1…30
 *   zdarzenie("przewodnik_wynik", { kategoria: "pompa-ciepla-powietrze-woda" });
 *   zdarzenie("klik_gdzie_kupic", { kategoria, wojewodztwo });
 *   zdarzenie("zapytanie_start");                          // robi to też <PolaAtrybucji /> w formularzu
 *   zdarzenie("karta_domu_pdf");
 * „zapytanie_wyslane” zapisuje serwer (akcja formularza) – wywołanie z przeglądarki nic nie robi.
 *
 * Co jest wysyłane (POST /api/sciezka, sendBeacon): nazwa, opcjonalnie kategoria i województwo, kategoria kanału
 * pierwszego dotyku oraz losowy identyfikator przebiegu. Bez IP w bazie, bez adresu strony, bez danych osobowych.
 *
 * Identyfikator przebiegu i pierwszy dotyk żyją w pamięci karty (giną po przeładowaniu). Do sessionStorage
 * (nadal nie ciasteczko, kasowane po zamknięciu karty) zapisujemy je dopiero po zgodzie na cookies statystyczne,
 * bo zapis w urządzeniu wymaga zgody (ePrivacy) – kwalifikacja prawna do potwierdzenia przez prawnika.
 */

const KLUCZ_PRZEBIEGU = "pcm_przebieg";
const KLUCZ_DOTYKU = "pcm_pierwszy_dotyk";

let przebiegWPamieci: string | null = null;
let dotykWPamieci: PierwszyDotyk | null = null;

const wPrzegladarce = () => typeof window !== "undefined";
const zgodaStatystyczna = () => wPrzegladarce() && moznaMierzyc(ciasteczkoZNaglowka(document.cookie, NAZWA_CIASTKA_ZGOD));

function czytaj(klucz: string): string | null {
  try { return zgodaStatystyczna() ? sessionStorage.getItem(klucz) : null; } catch { return null; }
}
function zapisz(klucz: string, wartosc: string) {
  try { if (zgodaStatystyczna()) sessionStorage.setItem(klucz, wartosc); } catch { /* tryb prywatny / brak miejsca */ }
}

function losowyId(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").slice(0, 24);
}

/** Identyfikator przebiegu lejka tej karty (losowy, bez związku z osobą). */
export function przebiegLejka(): string | null {
  if (!wPrzegladarce()) return null;
  przebiegWPamieci ??= czytaj(KLUCZ_PRZEBIEGU) ?? losowyId();
  zapisz(KLUCZ_PRZEBIEGU, przebiegWPamieci);
  return przebiegWPamieci;
}

/** Zapamiętuje pierwszy dotyk przy pierwszym wejściu w tej karcie (wywołuje komponent Analityka w układzie strony). */
export function zapamietajPierwszyDotyk(): PierwszyDotyk | null {
  if (!wPrzegladarce()) return null;
  if (!dotykWPamieci) {
    const zapisany = czytaj(KLUCZ_DOTYKU);
    try { dotykWPamieci = zapisany ? (JSON.parse(zapisany) as PierwszyDotyk) : null; } catch { dotykWPamieci = null; }
  }
  dotykWPamieci ??= zbudujPierwszyDotyk(location.href, document.referrer || null);
  zapisz(KLUCZ_DOTYKU, JSON.stringify(dotykWPamieci));
  return dotykWPamieci;
}

export const pierwszyDotyk = (): PierwszyDotyk | null => dotykWPamieci ?? zapamietajPierwszyDotyk();

/** Po zgodzie w banerze: przenosi bieżące wartości z pamięci do sessionStorage. */
export function utrwalPoZgodzie() {
  if (przebiegWPamieci) zapisz(KLUCZ_PRZEBIEGU, przebiegWPamieci);
  if (dotykWPamieci) zapisz(KLUCZ_DOTYKU, JSON.stringify(dotykWPamieci));
}

/** Zgłasza zdarzenie lejka. Nieznane nazwy są ignorowane (bez wyjątku – analityka nie może psuć strony). */
export function zdarzenie(nazwa: NazwaZdarzenia, dane: { kategoria?: string | null; wojewodztwo?: string | null } = {}) {
  if (!wPrzegladarce() || !rozpoznajZdarzenie(nazwa)) return;
  const tresc = JSON.stringify({
    nazwa,
    kategoria: dane.kategoria ?? null,
    wojewodztwo: dane.wojewodztwo ?? null,
    przebieg: przebiegLejka(),
    kanal: pierwszyDotyk()?.kanal ?? null,
  });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/sciezka", new Blob([tresc], { type: "application/json" }));
    else void fetch("/api/sciezka", { method: "POST", body: tresc, keepalive: true }).catch(() => {});
  } catch { /* bez wpływu na stronę */ }
}
