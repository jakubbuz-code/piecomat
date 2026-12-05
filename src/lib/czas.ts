/**
 * Czas polski (Europe/Warsaw) niezależnie od strefy serwera: data kalendarzowa i granice dni.
 * Czyste funkcje (bez „server-only”) – używane w raportach, terminach wniosków i serwisie.
 */
export const STREFA_CZASU = "Europe/Warsaw";

const czesci = new Intl.DateTimeFormat("en-CA", { timeZone: STREFA_CZASU, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

function pola(d: Date) {
  const c = Object.fromEntries(czesci.formatToParts(d).map((p) => [p.type, p.value]));
  return { r: Number(c.year), m: Number(c.month), d: Number(c.day), g: Number(c.hour), min: Number(c.minute), s: Number(c.second) };
}

/** Data kalendarzowa w Polsce: „RRRR-MM-DD”. */
export function dzienWarszawa(d: Date): string {
  const p = pola(d);
  return `${p.r}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Przesunięcie czasu polskiego względem UTC (ms) w danej chwili. */
function przesuniecie(chwila: number): number {
  const p = pola(new Date(chwila));
  return Date.UTC(p.r, p.m - 1, p.d, p.g, p.min, p.s) - Math.floor(chwila / 1000) * 1000;
}

/** Północ (00:00) czasu polskiego danego dnia „RRRR-MM-DD” jako chwila UTC. */
export function poczatekDniaWarszawa(dzien: string): Date {
  const [r, m, d] = dzien.split("-").map(Number);
  const utc = Date.UTC(r, m - 1, d);
  let t = utc - przesuniecie(utc);
  t = utc - przesuniecie(t); // poprawka przy zmianie czasu (DST)
  return new Date(t);
}

/** Dzień kalendarzowy przesunięty o n dni (arytmetyka na dacie, bez strefy). */
export function dodajDni(dzien: string, n: number): string {
  const [r, m, d] = dzien.split("-").map(Number);
  return new Date(Date.UTC(r, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Ostatnia milisekunda dnia „RRRR-MM-DD” czasu polskiego. */
export const koniecDniaWarszawa = (dzien: string) => new Date(poczatekDniaWarszawa(dodajDni(dzien, 1)).getTime() - 1);
