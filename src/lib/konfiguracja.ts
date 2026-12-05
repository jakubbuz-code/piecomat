/**
 * Pozostałe założenia porównań (ceny energii, horyzont, godziny call center).
 * Współczynniki silnika doboru (W/m², ocieplenie, próg, godziny, paliwa, C.W.U.) są w tabeli Konfiguracja
 * – definicje w src/lib/silnik/wspolczynniki.ts, edycja i zatwierdzanie w /panel/wspolczynniki.
 * Każda wartość ma źródło. „spec” = wartość orientacyjna wprost ze specyfikacji, do kalibracji przez nadzór.
 * „demo” = wartość pokazowa fazy A, NIE do użycia produkcyjnego. null = do uzupełnienia.
 */
export type Zrodlo = "spec" | "demo" | "nadzor";
export interface Wartosc<T> { wartosc: T; zrodlo: Zrodlo; opis: string }

export const przedzialyRokuBudowy = [
  { klucz: "do1980", etykieta: "przed 1980", wm2: [150, 200] as [number, number] },
  { klucz: "1980-1995", etykieta: "1980–1995", wm2: [100, 150] as [number, number] },
  { klucz: "1996-2008", etykieta: "1996–2008", wm2: [80, 100] as [number, number] },
  { klucz: "2009-2016", etykieta: "2009–2016", wm2: [60, 80] as [number, number] },
  { klucz: "od2017", etykieta: "od 2017", wm2: [40, 60] as [number, number] },
] as const;

export type PrzedzialRoku = (typeof przedzialyRokuBudowy)[number]["klucz"];

export const konfiguracja = {
  // Ceny energii, sprawności i horyzont porównania źródeł ciepła: grupy „porownanie.*” w /panel/wspolczynniki.
  godzinyCallCenter: { wartosc: { od: "10:00", do: "18:00", dni: "pon–pt" }, zrodlo: "spec", opis: "Godziny pracy call center" } as Wartosc<{ od: string; do: string; dni: string }>,
} as const;
