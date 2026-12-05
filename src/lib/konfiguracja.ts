/**
 * Konfiguracja obliczeń edytowalna z panelu nadzoru (w fazie B w tabeli Konfiguracja).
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
  wskaznikiWm2: { wartosc: przedzialyRokuBudowy, zrodlo: "spec", opis: "Wskaźniki W/m² wg roku budowy (sekcja 7, orientacyjne, do kalibracji)" } as Wartosc<typeof przedzialyRokuBudowy>,
  /** Położenie w przedziale W/m² wg ocieplenia: 1 = górna granica, 0 = dolna. */
  pozycjaWPrzedziale: { wartosc: { brak: 1, czesciowe: 0.5, pelne: 0, nie_wiem: 0.5 }, zrodlo: "demo", opis: "Ocieplenie przesuwa wynik w przedziale roku budowy" } as Wartosc<Record<string, number>>,
  progRozbieznosci: { wartosc: 0.25, zrodlo: "spec", opis: "Różnica metod powyżej progu → do weryfikacji (sekcja 7)" } as Wartosc<number>,
  rownowazneGodziny: { wartosc: 2000, zrodlo: "demo", opis: "Równoważna liczba godzin pracy w roku" } as Wartosc<number | null>,
  metrazDomyslny: { wartosc: 120, zrodlo: "demo", opis: "Metraż przy odpowiedzi „nie wiem”" } as Wartosc<number>,
  paliwa: {
    wartosc: {
      wegiel: { etykieta: "węgiel / ekogroszek", jednostka: "t", kWhNaJednostke: 7000, sprawnoscStara: 0.6 },
      pellet: { etykieta: "pellet", jednostka: "t", kWhNaJednostke: 4800, sprawnoscStara: 0.85 },
      drewno: { etykieta: "drewno", jednostka: "mp", kWhNaJednostke: 1600, sprawnoscStara: 0.6 },
      gaz: { etykieta: "gaz ziemny", jednostka: "m³", kWhNaJednostke: 10, sprawnoscStara: 0.85 },
      olej: { etykieta: "olej opałowy", jednostka: "l", kWhNaJednostke: 10, sprawnoscStara: 0.85 },
      prad: { etykieta: "prąd", jednostka: "kWh", kWhNaJednostke: 1, sprawnoscStara: 1 },
    },
    zrodlo: "demo",
    opis: "Wartości opałowe i sprawności starych źródeł – pokazowe, do uzupełnienia przez nadzór",
  },
  cwuNaOsobe: { wartosc: null, zrodlo: "demo", opis: "Zużycie C.W.U. na osobę – do uzupełnienia przez nadzór" } as Wartosc<number | null>,
  /** Ceny energii do porównania źródeł ciepła (zł/kWh energii końcowej) – pokazowe. */
  cenyEnergii: {
    wartosc: { prad: 1.0, pellet: 0.33, drewno: 0.2, gaz: 0.35, wegiel: 0.25 },
    zrodlo: "demo",
    opis: "Ceny paliw i energii – pokazowe, edytowalne przez klienta i nadzór",
  } as Wartosc<Record<string, number>>,
  horyzontLat: { wartosc: 15, zrodlo: "demo", opis: "Horyzont wykresu kosztu łącznego" } as Wartosc<number>,
  godzinyCallCenter: { wartosc: { od: "10:00", do: "18:00", dni: "pon–pt" }, zrodlo: "spec", opis: "Godziny pracy call center" } as Wartosc<{ od: string; do: string; dni: string }>,
} as const;
