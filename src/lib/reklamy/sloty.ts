/**
 * Sloty reklamowe zdefiniowane w kodzie (15g). Każdy slot ma rozmiar kreacji, oznaczenie i etap ścieżki.
 * Slot bez aktywnej, zaakceptowanej kampanii jest niewidoczny (komponent nic nie renderuje – układ strony się nie psuje).
 * Rozmiary to wymiary obszaru w układzie strony (px), nie parametry handlowe.
 */

export type IdSlotu = "kategoria-baner" | "wynik-partner" | "poradnik-wyroznienie" | "email-sekcja" | "pdf-sekcja";
export type Oznaczenie = "Reklama" | "Partner";

export interface Slot {
  id: IdSlotu;
  nazwa: string;
  gdzie: string;
  oznaczenie: Oznaczenie;
  /** Etap ścieżki klienta – element targetowania kontekstowego. */
  etap: "porownanie" | "wynik" | "poradnik" | "email" | "pdf";
  szerokosc: number;
  wysokosc: number;
  /** true = slot osadzony na stronie i działa; false = zdefiniowany, osadzenie w kolejnym etapie. */
  osadzony: boolean;
  zasady: string;
}

export const SLOTY: Record<IdSlotu, Slot> = {
  "kategoria-baner": {
    id: "kategoria-baner", nazwa: "Baner na stronie kategorii", gdzie: "Porównywarka kategorii (/porownaj/[kategoria]), nad listą urządzeń",
    oznaczenie: "Reklama", etap: "porownanie", szerokosc: 970, wysokosc: 250, osadzony: true,
    zasady: "Poza listą urządzeń i rankingiem; nie może wyglądać jak karta produktu.",
  },
  "wynik-partner": {
    id: "wynik-partner", nazwa: "Partner pod wynikiem doboru", gdzie: "Wynik doboru (/dobor/wynik), pod sekcjami wyniku, osobny blok",
    oznaczenie: "Partner", etap: "wynik", szerokosc: 728, wysokosc: 200, osadzony: true,
    zasady: "Osobny blok pod wynikiem; nie zmienia zestawu, wyceny ani rekomendowanego instalatora.",
  },
  "poradnik-wyroznienie": {
    id: "poradnik-wyroznienie", nazwa: "Wyróżnienie w poradniku", gdzie: "Artykuł poradnika (/poradniki/[slug]), po treści",
    oznaczenie: "Partner", etap: "poradnik", szerokosc: 728, wysokosc: 200, osadzony: true,
    zasady: "Po treści artykułu, wyraźnie oddzielone od tekstu redakcyjnego.",
  },
  "email-sekcja": {
    id: "email-sekcja", nazwa: "Sekcja w e-mailu", gdzie: "E-mail z poradnikiem PDF, sekcja tekstowa na końcu wiadomości (bez zliczania wyświetleń)",
    oznaczenie: "Reklama", etap: "email", szerokosc: 600, wysokosc: 200, osadzony: true,
    zasady: "Na końcu wiadomości, z oznaczeniem „Reklama”.",
  },
  "pdf-sekcja": {
    id: "pdf-sekcja", nazwa: "Sekcja w PDF", gdzie: "PDF wyceny i PDF porównania źródeł do pobrania – osobna ostatnia strona (załącznik do zapytania bez reklam)",
    oznaczenie: "Reklama", etap: "pdf", szerokosc: 500, wysokosc: 120, osadzony: true,
    zasady: "Ostatnia strona PDF, poza wyceną.",
  },
};

export const LISTA_SLOTOW = Object.values(SLOTY);
export const czySlot = (s: string): s is IdSlotu => s in SLOTY;
