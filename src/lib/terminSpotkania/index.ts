/**
 * Pole terminu spotkania w polskim formacie (zamiast natywnego datetime-local,
 * który w przeglądarkach z angielskim językiem pokazuje mm/dd/yyyy).
 * Dzień wybierany z listy (np. „pon. 21.12.2026”), godzina z listy co 15 min (24-godzinna).
 */

const DNI_TYGODNIA = ["niedz.", "pon.", "wt.", "śr.", "czw.", "pt.", "sob."] as const;

/** „RRRR-MM-DD” → „pon. 21.12.2026” (dzień kalendarzowy, bez stref czasowych). */
export function etykietaDnia(dzien: string): string {
  const [r, m, d] = dzien.split("-").map(Number);
  const dt = new Date(Date.UTC(r, m - 1, d));
  return `${DNI_TYGODNIA[dt.getUTCDay()]} ${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${r}`;
}

/** Kolejne dni od `odDnia` („RRRR-MM-DD”) włącznie: [wartość, etykieta]. */
export function dniSpotkania(odDnia: string, liczba = 60): [string, string][] {
  const [r, m, d] = odDnia.split("-").map(Number);
  const wynik: [string, string][] = [];
  for (let i = 0; i < liczba; i++) {
    const dt = new Date(Date.UTC(r, m - 1, d + i));
    const w = dt.toISOString().slice(0, 10);
    wynik.push([w, i === 0 ? `dziś, ${etykietaDnia(w)}` : i === 1 ? `jutro, ${etykietaDnia(w)}` : etykietaDnia(w)]);
  }
  return wynik;
}

/** Godziny „GG:MM” co `krokMin` minut w przedziale [od, do] (pełne godziny). */
export function godzinySpotkania(od = 6, doGodz = 22, krokMin = 15): string[] {
  const wynik: string[] = [];
  for (let min = od * 60; min <= doGodz * 60; min += krokMin) {
    wynik.push(`${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`);
  }
  return wynik;
}

/** Dzień + godzina → „RRRR-MM-DDTGG:MM” (format oczekiwany przez czasWarszawy). Pusty przy brakach. */
export function polaczTermin(dzien: string, godzina: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dzien) || !/^\d{2}:\d{2}$/.test(godzina)) return "";
  return `${dzien}T${godzina}`;
}
