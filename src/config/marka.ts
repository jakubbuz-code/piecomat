/**
 * Konfiguracja marki – jedno miejsce na nazwę, domenę, hasło i kolory.
 * Podmiana marki = zmiana tego pliku (i plików logo w public/logo).
 */
export const marka = {
  nazwa: "Piecomat",
  nazwaMala: "piecomat",
  czescPierwsza: "Piecomat",
  czescDruga: ".pl",
  domena: "piecomat.pl",
  haslo: "Dobierz. Policz. Ogrzej.",
  opis:
    "Dobierz ogrzewanie, porównaj źródła ciepła i poznaj koszt z montażem oraz szacunek dotacji.",
  zastrzezenie:
    "Piecomat to serwis prywatnej firmy. Nie jest związany z programem rządowym „Czyste Powietrze” ani z NFOŚiGW.",
  kolory: {
    granatNocy: "#172033",
    plomien: "#F97316",
    zar: "#C2410C",
    cieplaBiel: "#FFF8F2",
    dotacja: "#15803D",
    popiol: "#E2E8F0",
    tekstPomocniczy: "#475569",
    ramkaKarty: "#F1E4D8",
  },
  callCenter: { od: "10:00", do: "18:00", dni: [1, 2, 3, 4, 5] },
} as const;

export type Marka = typeof marka;
