/**
 * Moduł 15a: termin na przyjęcie zapytania przez instalatora.
 *
 * Zasada: limit liczy się w minutach pracy (godziny pracy w dni robocze, czas polski).
 * Zapytanie złożone poza godzinami pracy czeka na początek najbliższych godzin pracy.
 * Osobny limit dla dni wolnych (opcjonalny): jeśli ustawiony, zapytanie złożone w dzień wolny
 * dostaje ten limit liczony zegarowo od chwili złożenia.
 */

export interface UstawieniaCzasuReakcji {
  wlaczony: boolean;
  limitRoboczyMin: number;
  limitWolnyMin: number | null; // null = czeka na najbliższe godziny pracy
  godzinaOd: number; // 0–23
  godzinaDo: number; // 1–24
  dniRobocze: number[]; // 1 = poniedziałek … 7 = niedziela
  maksPrzekazan: number; // ile razy zapytanie może przejść do kolejnego instalatora
}

/** Wartości startowe; nadzór zmienia je w panelu (Moduły i przełączniki). Limit 2 h z przykładu w specyfikacji. */
export const domyslneUstawieniaCzasu: UstawieniaCzasuReakcji = {
  wlaczony: true,
  limitRoboczyMin: 120,
  limitWolnyMin: null,
  godzinaOd: 10, // godziny jak call center w specyfikacji (10–18, pn–pt); do potwierdzenia przez nadzór
  godzinaDo: 18,
  dniRobocze: [1, 2, 3, 4, 5],
  maksPrzekazan: 2,
};

const STREFA = "Europe/Warsaw";
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: STREFA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
const DNI: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Data, godzina i dzień tygodnia w czasie polskim. */
export function czasPolski(d: Date) {
  const c = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
  return { data: `${c.year}-${c.month}-${c.day}`, godzina: Number(c.hour), minuta: Number(c.minute), dzien: DNI[c.weekday as string] };
}

/** Wielkanoc (algorytm Meeusa/Jonesa/Butchera), zwraca [miesiąc 1–12, dzień]. */
function wielkanoc(r: number): [number, number] {
  const a = r % 19, b = Math.floor(r / 100), c = r % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}

const iso = (r: number, m: number, d: number) => `${r}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Ustawowe dni wolne od pracy w Polsce (ustawa z 18.01.1951; Wigilia od 2025 r.). */
export function swieta(r: number): Set<string> {
  const [m, d] = wielkanoc(r);
  const wlk = Date.UTC(r, m - 1, d);
  const przes = (dni: number) => { const x = new Date(wlk + dni * 86400_000); return iso(r, x.getUTCMonth() + 1, x.getUTCDate()); };
  const stale = [[1, 1], [1, 6], [5, 1], [5, 3], [8, 15], [11, 1], [11, 11], [12, 25], [12, 26]];
  if (r >= 2025) stale.push([12, 24]);
  return new Set([...stale.map(([mm, dd]) => iso(r, mm, dd)), przes(0), przes(1), przes(49), przes(60)]);
}

export function dzienRoboczy(d: Date, u: UstawieniaCzasuReakcji): boolean {
  const c = czasPolski(d);
  return u.dniRobocze.includes(c.dzien) && !swieta(Number(c.data.slice(0, 4))).has(c.data);
}

const wGodzinachPracy = (d: Date, u: UstawieniaCzasuReakcji) => {
  if (!dzienRoboczy(d, u)) return false;
  const g = czasPolski(d).godzina;
  return g >= u.godzinaOd && g < u.godzinaDo;
};

/** Termin przyjęcia dla zapytania przydzielonego w chwili `start`. */
export function terminPrzyjecia(start: Date, u: UstawieniaCzasuReakcji): Date {
  if (u.limitWolnyMin != null && !dzienRoboczy(start, u)) return new Date(start.getTime() + u.limitWolnyMin * 60_000);
  // Krok co minutę (od pełnej minuty); limit 31 dni chroni przed złą konfiguracją (np. brak dni roboczych).
  let t = Math.ceil(start.getTime() / 60_000) * 60_000;
  let zostalo = u.limitRoboczyMin;
  const koniec = t + 31 * 86400_000;
  while (zostalo > 0 && t < koniec) {
    if (wGodzinachPracy(new Date(t), u)) zostalo--;
    t += 60_000;
  }
  return new Date(t);
}

export function sprawdzUstawienia(u: UstawieniaCzasuReakcji): string | null {
  if (!Number.isInteger(u.limitRoboczyMin) || u.limitRoboczyMin < 5 || u.limitRoboczyMin > 7 * 24 * 60) return "Limit w godzinach pracy: 5 min – 7 dni.";
  if (u.limitWolnyMin != null && (!Number.isInteger(u.limitWolnyMin) || u.limitWolnyMin < 5 || u.limitWolnyMin > 7 * 24 * 60)) return "Limit w dni wolne: 5 min – 7 dni albo puste.";
  if (!(u.godzinaOd >= 0 && u.godzinaDo <= 24 && u.godzinaOd < u.godzinaDo)) return "Godziny pracy: początek musi być przed końcem.";
  if (u.dniRobocze.length === 0) return "Wybierz co najmniej jeden dzień roboczy.";
  if (!Number.isInteger(u.maksPrzekazan) || u.maksPrzekazan < 0 || u.maksPrzekazan > 10) return "Liczba przekazań: 0–10.";
  return null;
}
