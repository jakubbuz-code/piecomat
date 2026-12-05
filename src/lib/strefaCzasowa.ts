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
