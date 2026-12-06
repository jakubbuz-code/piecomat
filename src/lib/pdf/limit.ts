import { limitDlaIp } from "@/lib/ip";

/**
 * Limit generowania PDF (porównanie, wycena) w pamięci procesu: na IP w oknie godzinowym, a dla żądań bez IP
 * (brak X-Real-IP z nginx) – jeden wspólny limit. Progi techniczne (ochrona przed nadużyciem), nie parametry biznesowe.
 * Licznik znika przy restarcie i działa per proces – wystarczy do ochrony przed zalewem żądań.
 */
export const OKNO_PDF_MS = 3600_000;
export const LIMIT_PDF = { naIp: 30, globalnyBezIp: 300 } as const;
const MAKS_KLUCZY = 50_000;
const liczniki = new Map<string, { start: number; ile: number }>();

export function wLimiciePdf(ip: string | null, rodzaj: string, teraz = Date.now()): boolean {
  const lim = limitDlaIp(ip, LIMIT_PDF);
  const klucz = `${rodzaj}:${lim.klucz}`;
  if (liczniki.size > MAKS_KLUCZY) for (const [k, v] of liczniki) if (teraz - v.start >= OKNO_PDF_MS) liczniki.delete(k);
  const w = liczniki.get(klucz);
  if (!w || teraz - w.start >= OKNO_PDF_MS) {
    if (liczniki.size > MAKS_KLUCZY) return false;
    liczniki.set(klucz, { start: teraz, ile: 1 });
    return true;
  }
  if (w.ile >= lim.limit) return false;
  w.ile++;
  return true;
}

/** Tylko do testów. */
export const wyczyscLimityPdf = () => liczniki.clear();
