import type { UstawieniaCzasuReakcji } from "@/lib/czasReakcji/termin";

const DNI = ["pn", "wt", "śr", "cz", "pt", "sob", "nd"];

/** „pn–pt” dla ciągłego zakresu dni, inaczej lista „pn, śr, pt”. */
export function opisDni(dni: number[]): string {
  const d = [...new Set(dni)].filter((x) => x >= 1 && x <= 7).sort((a, b) => a - b);
  if (!d.length) return "";
  const ciagle = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return ciagle && d.length > 2 ? `${DNI[d[0] - 1]}–${DNI[d[d.length - 1] - 1]}` : d.map((x) => DNI[x - 1]).join(", ");
}

/** „2 godzin” / „90 minut” – w dopełniaczu, do zdania „w ciągu …”. */
export function opisLimitu(min: number): string {
  if (min % 60 === 0) { const h = min / 60; return `${h} ${h === 1 ? "godziny" : "godzin"}`; }
  return `${min} minut`;
}

/**
 * Opis czasu reakcji z konfiguracji modułu 15a (panel nadzoru). Brak ustawień, moduł wyłączony albo brak przekazań
 * = null → na stronie „do weryfikacji” (nie obiecujemy czegoś, czego system nie robi).
 */
export function opisCzasuReakcji(u: UstawieniaCzasuReakcji | null): { limit: string; godziny: string; przekazania: number } | null {
  if (!u || !u.wlaczony || !(u.limitRoboczyMin > 0) || !(u.maksPrzekazan > 0)) return null;
  const dni = opisDni(u.dniRobocze);
  return { limit: opisLimitu(u.limitRoboczyMin), godziny: `${dni ? `${dni}, ` : ""}${u.godzinaOd}:00–${u.godzinaDo}:00`, przekazania: u.maksPrzekazan };
}
