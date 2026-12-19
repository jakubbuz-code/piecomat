import { atrapaPlatnosciDozwolona, type Srodowisko } from "./tryb";

/**
 * Operator płatności doładowań portfela (15i). Dostawca zostanie wybrany później – na razie wyłącznie
 * ATRAPA w trybie testowym: nie pobiera prawdziwych pieniędzy, płatność potwierdza się na stronie atrapy.
 * Atrapa jest dostępna tylko przy DEMO_MODE=true albo PLATNOSCI_TRYB=test; w przeciwnym razie brak operatora.
 */
export interface OperatorPlatnosci {
  nazwa: string;
  testowy: boolean;
  /** Adres, pod który kierujemy instalatora, by opłacił płatność. */
  adresPlatnosci(platnoscId: string): string;
}

export const atrapaPlatnosci: OperatorPlatnosci = {
  nazwa: "atrapa",
  testowy: true,
  adresPlatnosci: (id) => `/instalator/portfel/platnosc/${id}`,
};

/** null = brak operatora płatności (doładowanie niedostępne). */
export function operatorPlatnosci(env: Srodowisko = process.env): OperatorPlatnosci | null {
  // Płatności produkcyjne są poza zakresem (sekcja 19: „Teraz nie robisz: płatności produkcyjnych”).
  return atrapaPlatnosciDozwolona(env) ? atrapaPlatnosci : null;
}
