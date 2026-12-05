/**
 * Tryby pracy portfela ze zmiennych środowiskowych (bez „server-only”, żeby testy mogły je sprawdzić).
 * - DEMO_MODE=true: instancja pokazowa – wszystkie operacje portfela są oznaczone jako demo, saldo liczy wpisy demo.
 * - PLATNOSCI_TRYB=test: atrapa operatora płatności poza trybem demo (doładowania testowe = wpisy demo,
 *   które NIE pokrywają opłat za zapytania).
 */
/** Zmienne środowiskowe (podzbiór process.env – w testach dowolny obiekt). */
export type Srodowisko = Record<string, string | undefined>;

export const trybDemo = (env: Srodowisko = process.env) => env.DEMO_MODE === "true";

/** Czy wolno użyć atrapy płatności (płatności produkcyjne są poza zakresem). */
export const atrapaPlatnosciDozwolona = (env: Srodowisko = process.env) => trybDemo(env) || env.PLATNOSCI_TRYB === "test";

export const BRAK_OPERATORA = "Doładowanie niedostępne: brak operatora płatności.";
