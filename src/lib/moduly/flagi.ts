/** Przełączniki modułów bez dodatkowych parametrów (sekcja 15: każdy moduł ma przełącznik w panelu nadzoru). Domyślnie wyłączone. */

export const KLUCZ_REKLAM = "reklamy.ustawienia";
export const KLUCZ_OFERT = "oferty.ustawienia";

export interface FlagaModulu { wlaczony: boolean }

export const scalFlage = (z: unknown): FlagaModulu => ({ wlaczony: !!z && typeof z === "object" && (z as Record<string, unknown>).wlaczony === true });
