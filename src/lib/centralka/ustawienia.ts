/**
 * Ustawienia centralki Piecomatu (15j), zapisywane w tabeli Konfiguracja.
 * Moduł domyślnie wyłączony. Nagrywanie rozmów domyślnie wyłączone – włączenie wymaga komunikatu dla rozmówców
 * (odtwarzanego przez operatora) i powoduje pokazanie zasad nagrywania w polityce prywatności.
 */

export const KLUCZ_CENTRALKI = "centralka.ustawienia";

export interface UstawieniaCentralki {
  wlaczony: boolean;
  nagrywanie: boolean;
  /** Komunikat odtwarzany obu rozmówcom przed połączeniem, gdy nagrywanie jest włączone. */
  komunikatNagrywania: string;
  /** Sekret podpisu webhooka operatora – zaszyfrowany (src/lib/sekrety.ts); null = webhook nieaktywny. */
  sekretWebhooka: string | null;
}

export const domyslneCentralki: UstawieniaCentralki = { wlaczony: false, nagrywanie: false, komunikatNagrywania: "", sekretWebhooka: null };

export function scalCentralke(z: unknown): UstawieniaCentralki {
  const o = (z && typeof z === "object" ? z : {}) as Record<string, unknown>;
  return {
    wlaczony: o.wlaczony === true,
    nagrywanie: o.nagrywanie === true,
    komunikatNagrywania: typeof o.komunikatNagrywania === "string" ? o.komunikatNagrywania : "",
    sekretWebhooka: typeof o.sekretWebhooka === "string" && o.sekretWebhooka ? o.sekretWebhooka : null,
  };
}

/** Walidacja przed zapisem: nagrywanie tylko z komunikatem dla rozmówców. */
export function sprawdzCentralke(u: UstawieniaCentralki): string | null {
  if (u.komunikatNagrywania.length > 500) return "Komunikat o nagrywaniu: maks. 500 znaków.";
  if (u.nagrywanie && u.komunikatNagrywania.trim().length < 20) return "Włączenie nagrywania wymaga komunikatu dla rozmówców (min. 20 znaków).";
  return null;
}

/** Czy nagrywać dane połączenie: tylko gdy moduł i nagrywanie są włączone, a komunikat jest ustawiony. */
export const nagrywajPolaczenie = (u: UstawieniaCentralki) => u.wlaczony && u.nagrywanie && u.komunikatNagrywania.trim().length >= 20;
