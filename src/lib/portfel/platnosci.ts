/**
 * Operator płatności doładowań portfela (15i). Dostawca zostanie wybrany później – na start wyłącznie
 * ATRAPA w trybie testowym: nie pobiera prawdziwych pieniędzy, płatność potwierdza się na stronie atrapy.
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

export function operatorPlatnosci(): OperatorPlatnosci {
  // Płatności produkcyjne są poza zakresem (sekcja 19: „Teraz nie robisz: płatności produkcyjnych”).
  return atrapaPlatnosci;
}
