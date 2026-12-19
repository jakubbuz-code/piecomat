/** Słownik pozycji prac montażowych (sekcja 9). Same nazwy i jednostki – stawki są w bazie (StawkaPrac). */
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

export const nazwaPracy = (k: string) => pozycjePrac.find((p) => p.klucz === k)?.nazwa ?? k;
