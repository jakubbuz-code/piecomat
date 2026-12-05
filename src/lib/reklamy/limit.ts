import { limitDlaIp } from "@/lib/ip";

/**
 * Ochrona liczników reklam (15g) przed nabijaniem: zliczamy tylko żądania z naszej strony (Sec-Fetch-Site: same-origin –
 * brak nagłówka = brak zliczenia) i z limitem w pamięci procesu na IP + kampanię w oknie godzinowym.
 * Limit w pamięci działa per proces i znika przy restarcie – liczniki są przybliżone (opis w panelu kampanii).
 * IP służy wyłącznie jako klucz limitu w pamięci, nie jest zapisywane w bazie.
 */

export const OKNO_MS = 3600_000;
/** Progi techniczne (ochrona przed nadużyciem), nie parametry rozliczeń. */
export const LIMITY = {
  wyswietlenie: { naIp: 60, globalnyBezIp: 2000 },
  klikniecie: { naIp: 10, globalnyBezIp: 500 },
} as const;
const MAKS_KLUCZY = 50_000;

export type RodzajZdarzenia = keyof typeof LIMITY;

/** true tylko dla żądania z tej samej domeny; brak nagłówka (stare przeglądarki, skrypty) = odrzucenie. */
export const zNaszejStrony = (h: { get(nazwa: string): string | null }) => h.get("sec-fetch-site") === "same-origin";

const liczniki = new Map<string, { start: number; ile: number }>();

/** Czy zdarzenie zmieścić w limicie (i zarejestrować je). */
export function wLimicie(ip: string | null, kampaniaId: string, rodzaj: RodzajZdarzenia, teraz = Date.now()): boolean {
  const lim = limitDlaIp(ip, LIMITY[rodzaj]);
  const klucz = `${rodzaj}:${kampaniaId}:${lim.klucz}`;
  if (liczniki.size > MAKS_KLUCZY) for (const [k, v] of liczniki) if (teraz - v.start >= OKNO_MS) liczniki.delete(k);
  const w = liczniki.get(klucz);
  if (!w || teraz - w.start >= OKNO_MS) {
    if (liczniki.size > MAKS_KLUCZY) return false; // po sprzątaniu nadal pełno – zalew żądań, nie zliczamy
    liczniki.set(klucz, { start: teraz, ile: 1 });
    return true;
  }
  if (w.ile >= lim.limit) return false;
  w.ile++;
  return true;
}

/** Tylko do testów. */
export const wyczyscLimity = () => liczniki.clear();
