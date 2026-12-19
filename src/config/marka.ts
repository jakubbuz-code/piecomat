/**
 * Konfiguracja marki – jedno miejsce na nazwę, domenę, hasło i kolory.
 * Podmiana marki = zmiana tego pliku (i plików logo w public/logo).
 */
export const marka = {
  nazwa: "Piecomat",
  nazwaMala: "piecomat",
  czescPierwsza: "pieco",
  czescDruga: "mat",
  domena: "piecomat.pl",
  haslo: "Dobierz. Policz. Ogrzej.",
  opis:
    "Dobierz ogrzewanie, porównaj źródła ciepła i poznaj koszt z montażem oraz szacunek dotacji.",
  zastrzezenie:
    "Piecomat to serwis prywatnej firmy. Nie jest związany z programem rządowym „Czyste Powietrze” ani z NFOŚiGW.",
  kolory: {
    granatNocy: "#141A26",
    plomien: "#F97316",
    zar: "#C2410C",
    cieplaBiel: "#F6F4EF",
    dotacja: "#15803D",
    popiol: "#E4E0D7",
    tekstPomocniczy: "#4A5263",
    ramkaKarty: "#E2DED5",
  },
  callCenter: { od: "10:00", do: "18:00", dni: [1, 2, 3, 4, 5] },
} as const;

export type Marka = typeof marka;
