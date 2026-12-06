/** Formatowanie kwot i wartości. Brak wartości nigdy nie staje się liczbą. Daty zawsze w czasie polskim. */
import { STREFA_CZASU } from "./czas";

export const WYCENA_PO_KONTAKCIE = "wycena po kontakcie";
export const DO_WERYFIKACJI = "do weryfikacji";
export const BRAK_DANYCH = "brak danych";

const zl = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 });
const liczba = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });

export function kwota(v: number | null | undefined, gdyBrak = WYCENA_PO_KONTAKCIE): string {
  return v == null || Number.isNaN(v) ? gdyBrak : zl.format(v);
}

export function wartosc(v: number | string | boolean | null | undefined, jednostka?: string, gdyBrak = BRAK_DANYCH): string {
  if (v == null || v === "") return gdyBrak;
  if (typeof v === "boolean") return v ? "tak" : "nie";
  const t = typeof v === "number" ? liczba.format(v) : v;
  return jednostka ? `${t} ${jednostka}` : t;
}

export function kw(v: number | null | undefined): string {
  return v == null ? DO_WERYFIKACJI : `${liczba.format(v)} kW`;
}

export function data(d: string | Date): string {
  return new Date(d).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric", timeZone: STREFA_CZASU });
}

export function dataGodzina(d: string | Date): string {
  return new Date(d).toLocaleString("pl-PL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: STREFA_CZASU });
}

/** Zaokrąglenie w górę do 10 zł (cena rynkowa + 5%, sekcja 6). */
export function cenaRynkowaPlus5(srednia: number): number {
  return Math.ceil((srednia * 1.05) / 10) * 10;
}

/** Liczba lat z poprawną odmianą: 1 rok, 2–4 lata (bez 12–14), pozostałe lat. Ułamki: „lat” („2,5 roku” byłoby poprawniejsze, ale nie występuje w danych). */
export function lata(n: number): string {
  const liczba = n.toLocaleString("pl-PL");
  if (!Number.isInteger(n)) return `${liczba} roku`;
  if (n === 1) return `${liczba} rok`;
  const j = n % 10, d = n % 100;
  return `${liczba} ${j >= 2 && j <= 4 && (d < 12 || d > 14) ? "lata" : "lat"}`;
}
