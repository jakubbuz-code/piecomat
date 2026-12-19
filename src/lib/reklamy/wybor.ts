import type { IdSlotu } from "./sloty";

/**
 * Wybór kampanii do slotu (15g) – czysta funkcja. Targetowanie wyłącznie kontekstowe: slot, kategoria i województwo
 * ze strony, którą ktoś właśnie ogląda. Bez profilu, historii ani identyfikatora użytkownika.
 * Moduł reklam NIE jest importowany przez dobór, ranking, wycenę ani przydział instalatora (test: niezaleznosc.test.ts).
 */

export interface KampaniaDoWyboru {
  id: string;
  slot: string;
  status: string;
  od: Date;
  do: Date;
  kategorie: string[];
  wojewodztwa: string[];
  limitWyswietlen: number | null;
  /** Suma zliczonych wyświetleń (tylko po zgodzie cookies). */
  wyswietlenia: number;
  /** Kreacja sprawdzona i dostępna (plik po akceptacji). */
  maKreacje: boolean;
}

export interface Kontekst {
  kategoria?: string | null;
  wojewodztwo?: string | null;
}

export function kampaniaAktywna(k: KampaniaDoWyboru, teraz: Date): boolean {
  if (k.status !== "ZAAKCEPTOWANA" || !k.maKreacje) return false;
  if (teraz < k.od || teraz > k.do) return false;
  return k.limitWyswietlen == null || k.wyswietlenia < k.limitWyswietlen;
}

/** Pusta lista celów = bez ograniczenia. Lista niepusta, a kontekst nieznany = nie pasuje. */
export function pasujeDoKontekstu(k: Pick<KampaniaDoWyboru, "kategorie" | "wojewodztwa">, c: Kontekst): boolean {
  const pasuje = (cele: string[], v?: string | null) => cele.length === 0 || (!!v && cele.includes(v));
  return pasuje(k.kategorie, c.kategoria) && pasuje(k.wojewodztwa, c.wojewodztwo);
}

/**
 * Jedna kampania dla slotu albo null (slot niewidoczny). Przy kilku pasujących – rotacja co minutę
 * w stałej kolejności (po id), niezależna od użytkownika.
 */
export function wybierzKampanie<T extends KampaniaDoWyboru>(lista: T[], slot: IdSlotu, c: Kontekst, teraz: Date): T | null {
  const pasujace = lista.filter((k) => k.slot === slot && kampaniaAktywna(k, teraz) && pasujeDoKontekstu(k, c)).sort((a, b) => a.id.localeCompare(b.id));
  if (!pasujace.length) return null;
  return pasujace[Math.floor(teraz.getTime() / 60_000) % pasujace.length];
}
