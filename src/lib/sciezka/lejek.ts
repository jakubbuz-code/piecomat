import { z } from "zod";

/** Konwersja ścieżki (15h): start doboru → wynik → zapytanie → przyjęte → montaż. Zdarzenia bez danych osobowych. */
export const ETAPY_SCIEZKI = ["START_DOBORU", "WYNIK", "ZAPYTANIE", "PRZYJETE", "MONTAZ"] as const;
export type EtapSciezki = (typeof ETAPY_SCIEZKI)[number];
export const ETYKIETY_SCIEZKI: Record<EtapSciezki, string> = {
  START_DOBORU: "Start doboru", WYNIK: "Wynik doboru", ZAPYTANIE: "Zapytanie", PRZYJETE: "Przyjęte przez instalatora", MONTAZ: "Montaż zakończony",
};
/** Etapy zgłaszane z przeglądarki; pozostałe zapisuje serwer (nie da się ich podrobić z zewnątrz). */
export const ETAPY_Z_PRZEGLADARKI = ["START_DOBORU", "WYNIK"] as const;

const tekst = z.string().trim().max(60).regex(/^[\p{L}0-9 _-]*$/u).optional().nullable();
export const schematZdarzenia = z.object({ etap: z.enum(ETAPY_Z_PRZEGLADARKI), kategoria: tekst, wojewodztwo: tekst }).strict();

export function lejek(liczby: Partial<Record<EtapSciezki, number>>) {
  return ETAPY_SCIEZKI.map((etap, i) => {
    const liczba = liczby[etap] ?? 0;
    const poprzednia = i === 0 ? null : liczby[ETAPY_SCIEZKI[i - 1]] ?? 0;
    return { etap, nazwa: ETYKIETY_SCIEZKI[etap], liczba, procentPoprzedniego: poprzednia ? Math.round((liczba / poprzednia) * 1000) / 10 : null };
  });
}

/**
 * Prosty limit w pamięci procesu (okno stałe) dla /api/sciezka: chroni tabelę statystyk przed zalewem z jednego IP.
 * Nie przechowuje adresów dłużej niż okno; przy przepełnieniu mapy czyści wpisy wygasłe, a w ostateczności całą mapę.
 */
export function limitWPamieci(o: { limit: number; oknoMs: number; maksKluczy?: number }) {
  const mapa = new Map<string, { start: number; ile: number }>();
  const maks = o.maksKluczy ?? 10_000;
  return (klucz: string, teraz = Date.now()): boolean => {
    let w = mapa.get(klucz);
    if (!w || teraz - w.start >= o.oknoMs) {
      if (!w && mapa.size >= maks) {
        for (const [k, v] of mapa) if (teraz - v.start >= o.oknoMs) mapa.delete(k);
        if (mapa.size >= maks) mapa.clear();
      }
      w = { start: teraz, ile: 0 };
      mapa.set(klucz, w);
    }
    w.ile++;
    return w.ile <= o.limit;
  };
}
