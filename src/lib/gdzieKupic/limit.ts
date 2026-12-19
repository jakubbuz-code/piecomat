import { limitDlaIp } from "@/lib/ip";

/**
 * Ochrona licznika przejść do sklepów przed nabijaniem: limit w pamięci procesu na IP + ofertę w oknie godzinowym
 * i pomijanie robotów. IP służy wyłącznie jako klucz limitu w pamięci – nie jest zapisywane w bazie.
 * Przekierowanie działa zawsze; nie zliczamy tylko nadmiarowych kliknięć.
 */
export const OKNO_MS = 3600_000;
export const LIMIT = { naIp: 5, globalnyBezIp: 500 } as const;
const MAKS_KLUCZY = 50_000;
const liczniki = new Map<string, { start: number; ile: number }>();

export const robot = (ua: string | null) => !ua || /bot|crawl|spider|slurp|preview|fetch|curl|wget|python|headless|monitor/i.test(ua);

export function wLimicieKlikniec(ip: string | null, ofertaId: string, teraz = Date.now()): boolean {
  const lim = limitDlaIp(ip, LIMIT);
  const klucz = `${ofertaId}:${lim.klucz}`;
  if (liczniki.size > MAKS_KLUCZY) for (const [k, v] of liczniki) if (teraz - v.start >= OKNO_MS) liczniki.delete(k);
  const w = liczniki.get(klucz);
  if (!w || teraz - w.start >= OKNO_MS) {
    if (liczniki.size > MAKS_KLUCZY) return false;
    liczniki.set(klucz, { start: teraz, ile: 1 });
    return true;
  }
  if (w.ile >= lim.limit) return false;
  w.ile++;
  return true;
}
