import { z } from "zod";

/** Konwersja ścieżki (15h): start doboru → wynik → zapytanie → przyjęte → montaż. Zdarzenia bez danych osobowych. */
export const ETAPY_SCIEZKI = ["START_DOBORU", "WYNIK", "ZAPYTANIE", "PRZYJETE", "MONTAZ"] as const;
/** Zdarzenia lejka strony (12.12): przewodnik A2, „Gdzie kupić”, formularz zapytania, PDF karty domu. */
export const ETAPY_LEJKA_STRONY = ["PRZEWODNIK_START", "PRZEWODNIK_KROK", "PRZEWODNIK_WYNIK", "KLIK_GDZIE_KUPIC", "ZAPYTANIE_START", "KARTA_DOMU_PDF"] as const;
export const WSZYSTKIE_ETAPY = [...ETAPY_SCIEZKI, ...ETAPY_LEJKA_STRONY] as const;
export type EtapSciezki = (typeof WSZYSTKIE_ETAPY)[number];
export const ETYKIETY_SCIEZKI: Record<EtapSciezki, string> = {
  START_DOBORU: "Start doboru", WYNIK: "Wynik doboru", ZAPYTANIE: "Zapytanie", PRZYJETE: "Przyjęte przez instalatora", MONTAZ: "Montaż zakończony",
  PRZEWODNIK_START: "Przewodnik: start", PRZEWODNIK_KROK: "Przewodnik: krok", PRZEWODNIK_WYNIK: "Przewodnik: wynik (3 propozycje)",
  KLIK_GDZIE_KUPIC: "Klik „Gdzie kupić”", ZAPYTANIE_START: "Formularz zapytania otwarty", KARTA_DOMU_PDF: "PDF karty domu",
};

/**
 * Publiczne nazwy zdarzeń (funkcja klienta `zdarzenie(nazwa, dane)` z src/lib/analityka/zdarzenia.ts) → etap w bazie.
 * `przewodnik_krok_N` (N = 1…30) → PRZEWODNIK_KROK z numerem kroku. `zapytanie_wyslane` zapisuje wyłącznie serwer
 * (akcja formularza), więc z przeglądarki jest ignorowane – nie da się podbić liczby zapytań.
 */
export const ZDARZENIA_KLIENTA = {
  przewodnik_start: "PRZEWODNIK_START",
  przewodnik_wynik: "PRZEWODNIK_WYNIK",
  klik_gdzie_kupic: "KLIK_GDZIE_KUPIC",
  zapytanie_start: "ZAPYTANIE_START",
  karta_domu_pdf: "KARTA_DOMU_PDF",
  dobor_start: "START_DOBORU",
  dobor_wynik: "WYNIK",
} as const satisfies Record<string, EtapSciezki>;
export type NazwaZdarzenia = keyof typeof ZDARZENIA_KLIENTA | `przewodnik_krok_${number}` | "zapytanie_wyslane";
export const MAKS_KROK = 30;

/** Nazwa publiczna → etap (i krok). null = nieznana albo zarezerwowana dla serwera. */
export function rozpoznajZdarzenie(nazwa: string): { etap: EtapSciezki; krok: number | null } | null {
  const k = /^przewodnik_krok_(\d{1,2})$/.exec(nazwa);
  if (k) {
    const n = Number(k[1]);
    return n >= 1 && n <= MAKS_KROK ? { etap: "PRZEWODNIK_KROK", krok: n } : null;
  }
  const etap = (ZDARZENIA_KLIENTA as Record<string, EtapSciezki>)[nazwa];
  return etap ? { etap, krok: null } : null;
}

/** Losowy identyfikator przebiegu lejka (bez danych osobowych): 16–32 znaki [a-z0-9]. */
export const WZOR_PRZEBIEGU = /^[a-z0-9]{16,32}$/;
/** Kategorie źródła ruchu (bez identyfikatorów kampanii i kliknięć). */
export const KANALY = ["bezposrednie", "wyszukiwarka", "platne", "spolecznosci", "email", "kampania", "odeslanie", "wewnetrzne"] as const;
export type Kanal = (typeof KANALY)[number];

/** Etapy zgłaszane z przeglądarki; pozostałe zapisuje serwer (nie da się ich podrobić z zewnątrz). */
export const ETAPY_Z_PRZEGLADARKI = ["START_DOBORU", "WYNIK"] as const;

const tekst = z.string().trim().max(60).regex(/^[\p{L}0-9 _-]*$/u).optional().nullable();
/** Stary format (komponent ZdarzenieSciezki do 11.12): { etap, kategoria, wojewodztwo }. */
export const schematZdarzenia = z.object({ etap: z.enum(ETAPY_Z_PRZEGLADARKI), kategoria: tekst, wojewodztwo: tekst }).strict();
/** Nowy format (funkcja `zdarzenie`): nazwa publiczna + kontekst bez danych osobowych. */
export const schematZdarzeniaLejka = z.object({
  nazwa: z.string().max(40),
  kategoria: tekst,
  wojewodztwo: tekst,
  przebieg: z.string().regex(WZOR_PRZEBIEGU).optional().nullable(),
  kanal: z.enum(KANALY).optional().nullable(),
}).strict();

export type ZdarzenieDoZapisu = { etap: EtapSciezki; krok: number | null; kategoria?: string | null; wojewodztwo?: string | null; przebieg?: string | null; kanal?: string | null };

/** Treść z /api/sciezka (stary lub nowy format) → zdarzenie do zapisu albo null (odrzucone bez informacji zwrotnej). */
export function zdarzenieZTresci(surowe: unknown): ZdarzenieDoZapisu | null {
  const stary = schematZdarzenia.safeParse(surowe);
  if (stary.success) return { etap: stary.data.etap, krok: null, kategoria: stary.data.kategoria, wojewodztwo: stary.data.wojewodztwo };
  const nowy = schematZdarzeniaLejka.safeParse(surowe);
  if (!nowy.success) return null;
  const r = rozpoznajZdarzenie(nowy.data.nazwa);
  if (!r) return null;
  return { ...r, kategoria: nowy.data.kategoria, wojewodztwo: nowy.data.wojewodztwo, przebieg: nowy.data.przebieg, kanal: nowy.data.kanal };
}

export function lejek(liczby: Partial<Record<EtapSciezki, number>>) {
  return ETAPY_SCIEZKI.map((etap, i) => {
    const liczba = liczby[etap] ?? 0;
    const poprzednia = i === 0 ? null : liczby[ETAPY_SCIEZKI[i - 1]] ?? 0;
    return { etap, nazwa: ETYKIETY_SCIEZKI[etap], liczba, procentPoprzedniego: poprzednia ? Math.round((liczba / poprzednia) * 1000) / 10 : null };
  });
}

/** Kolejność wierszy raportu lejka strony (kroki przewodnika wstawiane po starcie). */
const KOLEJNOSC_LEJKA: EtapSciezki[] = ["PRZEWODNIK_START", "PRZEWODNIK_KROK", "PRZEWODNIK_WYNIK", "START_DOBORU", "WYNIK", "KLIK_GDZIE_KUPIC", "KARTA_DOMU_PDF", "ZAPYTANIE_START", "ZAPYTANIE", "PRZYJETE", "MONTAZ"];

export interface WierszLiczbLejka { etap: EtapSciezki; krok: number | null; zdarzenia: number; przebiegi: number }
export interface WierszRaportuLejka extends WierszLiczbLejka { nazwa: string; procentStartu: number | null }

/**
 * Raport lejka strony: liczba zdarzeń i unikalnych przebiegów (identyfikator karty przeglądarki – bez niego lejek
 * mógł przekraczać 100%). Procent liczony z unikalnych przebiegów względem startu przewodnika.
 */
export function raportLejka(wiersze: WierszLiczbLejka[]): WierszRaportuLejka[] {
  const start = wiersze.find((w) => w.etap === "PRZEWODNIK_START" && w.krok == null)?.przebiegi ?? 0;
  const posortowane = [...wiersze].sort((a, b) => KOLEJNOSC_LEJKA.indexOf(a.etap) - KOLEJNOSC_LEJKA.indexOf(b.etap) || (a.krok ?? 0) - (b.krok ?? 0));
  return posortowane.map((w) => ({
    ...w,
    nazwa: w.etap === "PRZEWODNIK_KROK" ? `Przewodnik: krok ${w.krok ?? "?"}` : ETYKIETY_SCIEZKI[w.etap],
    procentStartu: start ? Math.round((w.przebiegi / start) * 1000) / 10 : null,
  }));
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
