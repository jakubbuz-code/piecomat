import { limitDlaIp } from "@/lib/ip";

/**
 * Limit zapytań do asystenta w pamięci procesu: na IP w oknie godzinowym, a dla żądań bez IP – wspólny limit.
 * Progi techniczne (ochrona przed nadużyciem i kosztami API), nie parametry biznesowe. IP nie trafia do bazy.
 */
export const OKNO_ASYSTENTA_MS = 3600_000;
export const LIMIT_ASYSTENTA = { naIp: 30, globalnyBezIp: 300 } as const;
const MAKS_KLUCZY = 50_000;
const liczniki = new Map<string, { start: number; ile: number }>();

export function wLimicieAsystenta(ip: string | null, teraz = Date.now()): boolean {
  const lim = limitDlaIp(ip, LIMIT_ASYSTENTA);
  if (liczniki.size > MAKS_KLUCZY) for (const [k, v] of liczniki) if (teraz - v.start >= OKNO_ASYSTENTA_MS) liczniki.delete(k);
  const w = liczniki.get(lim.klucz);
  if (!w || teraz - w.start >= OKNO_ASYSTENTA_MS) {
    if (liczniki.size > MAKS_KLUCZY) return false;
    liczniki.set(lim.klucz, { start: teraz, ile: 1 });
    return true;
  }
  if (w.ile >= lim.limit) return false;
  w.ile++;
  return true;
}

/** Tylko do testów. */
export const wyczyscLimityAsystenta = () => liczniki.clear();
