/** Pozycje prac montażowych (sekcja 9). Stawki pokazowe tylko dla województwa małopolskiego (demo). */
export const pozycjePrac = [
  { klucz: "demontaz", nazwa: "Demontaż starego źródła ciepła", jednostka: "kpl." },
  { klucz: "montaz_kociol", nazwa: "Montaż kotła na paliwo stałe", jednostka: "kpl." },
  { klucz: "montaz_pc", nazwa: "Montaż pompy ciepła", jednostka: "kpl." },
  { klucz: "montaz_gaz", nazwa: "Montaż kotła gazowego", jednostka: "kpl." },
  { klucz: "przylaczenie", nazwa: "Przyłączenie do instalacji C.O.", jednostka: "kpl." },
  { klucz: "uruchomienie", nazwa: "Uruchomienie", jednostka: "kpl." },
  { klucz: "rury_mb", nazwa: "Rury (wymiana orurowania)", jednostka: "mb" },
  { klucz: "przebicie", nazwa: "Przebicie przez ścianę", jednostka: "szt." },
  { klucz: "grzejnik", nazwa: "Montaż grzejnika", jednostka: "szt." },
  { klucz: "wklad", nazwa: "Montaż wkładu kominowego", jednostka: "kpl." },
  { klucz: "zasobnik", nazwa: "Montaż zasobnika / bufora", jednostka: "szt." },
] as const;

export type KluczPracy = (typeof pozycjePrac)[number]["klucz"];

export interface Stawka { pozycja: KluczPracy; kwota: number | null; zakres: { woj?: string; powiat?: string }; instalatorId?: string; demo: boolean }

export const stawkiRegionalne: Stawka[] = [
  { pozycja: "demontaz", kwota: 900, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "montaz_kociol", kwota: 2800, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "montaz_pc", kwota: 5500, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "montaz_gaz", kwota: 2400, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "przylaczenie", kwota: 1200, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "uruchomienie", kwota: 600, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "rury_mb", kwota: 85, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "przebicie", kwota: 150, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "grzejnik", kwota: 350, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "wklad", kwota: 1800, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "zasobnik", kwota: 500, zakres: { woj: "małopolskie" }, demo: true },
  { pozycja: "montaz_kociol", kwota: 3000, zakres: { woj: "małopolskie", powiat: "nowotarski" }, demo: true },
];

/** Stawki instalatorów (demo). */
export const stawkiInstalatorow: Stawka[] = [
  { pozycja: "montaz_kociol", kwota: 2600, zakres: { woj: "małopolskie", powiat: "wielicki" }, instalatorId: "i1", demo: true },
  { pozycja: "montaz_pc", kwota: 5200, zakres: { woj: "małopolskie" }, instalatorId: "i1", demo: true },
  { pozycja: "rury_mb", kwota: 95, zakres: {}, instalatorId: "i1", demo: true },
  { pozycja: "montaz_pc", kwota: 7400, zakres: { woj: "małopolskie" }, instalatorId: "i2", demo: true },
];

/** Wartości domyślne kalkulatora – ustawia nadzór techniczny (tu: demo). */
export const domyslneKalkulatora = { rurMb: 20, rurZakres: [10, 40] as [number, number], przebicia: 2, demo: true };
