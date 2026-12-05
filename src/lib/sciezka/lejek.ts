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
