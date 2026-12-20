/** Daty kalendarzowe w strefie Europe/Warsaw (ceny, reguły, terminy liczymy według kalendarza w Polsce). */
export const STREFA_PL = "Europe/Warsaw";

const formatDnia = new Intl.DateTimeFormat("sv-SE", { timeZone: STREFA_PL, year: "numeric", month: "2-digit", day: "2-digit" });

/** Dzień w czasie polskim: „RRRR-MM-DD” (np. domyślne „dziś” w polu typu date). */
export const dzienWarszawa = (d: Date = new Date()): string => formatDnia.format(d);

/**
 * „RRRR-MM-DD” → północ tego dnia w czasie polskim (Date w UTC, z uwzględnieniem czasu letniego).
 * null = zły format albo nieistniejący dzień (np. 2027-02-31).
 */
export function polnocWarszawy(tekst: string): Date | null {
  const t = tekst.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const utc = new Date(`${t}T00:00:00Z`);
  if (Number.isNaN(utc.getTime()) || utc.toISOString().slice(0, 10) !== t) return null;
  const naStrefe = (tz: string) => new Date(utc.toLocaleString("en-US", { timeZone: tz })).getTime();
  return new Date(utc.getTime() - (naStrefe(STREFA_PL) - naStrefe("UTC")));
}

/** „RRRR-MM-DDTGG:MM” (pole datetime-local) w czasie polskim → Date (UTC). null = zły format. */
export function czasWarszawy(tekst: string): Date | null {
  const t = tekst.trim();
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const polnoc = polnocWarszawy(m[1]);
  const g = Number(m[2]), min = Number(m[3]);
  if (!polnoc || g > 23 || min > 59) return null;
  // Godzina ścienna: liczymy od północy w UTC, potem korekta o przesunięcie strefy w tej chwili (zmiana czasu w nocy).
  const utc = new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`);
  const naStrefe = (tz: string) => new Date(utc.toLocaleString("en-US", { timeZone: tz })).getTime();
  return new Date(utc.getTime() - (naStrefe(STREFA_PL) - naStrefe("UTC")));
}
