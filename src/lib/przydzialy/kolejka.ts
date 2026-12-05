export interface WpisPrzydzialu { instalatorId: string; woj: string; powiat: string | null; kolejnosc: number }
export interface StanInstalatora { id: string; aktywny: boolean; wstrzymany: boolean; kategorie: string[] }

/**
 * Kolejka instalatorów dla lokalizacji: najpierw przydziały na powiat, potem na całe województwo, każda grupa wg kolejności.
 * Pomija nieaktywnych, wstrzymanych i tych bez danej kategorii. Bez duplikatów.
 */
export function ulozKolejke(przydzialy: WpisPrzydzialu[], instalatorzy: StanInstalatora[], woj: string, powiat: string | null, kategoria?: string | null): string[] {
  const norm = (s: string) => s.trim().toLocaleLowerCase("pl");
  const pasuje = (id: string) => {
    const i = instalatorzy.find((x) => x.id === id);
    return Boolean(i && i.aktywny && !i.wstrzymany && (!kategoria || i.kategorie.includes(kategoria)));
  };
  const zWoj = przydzialy.filter((p) => norm(p.woj) === norm(woj));
  const posortuj = (l: WpisPrzydzialu[]) => [...l].sort((a, b) => a.kolejnosc - b.kolejnosc).map((p) => p.instalatorId);
  const naPowiat = powiat ? posortuj(zWoj.filter((p) => p.powiat && norm(p.powiat) === norm(powiat))) : [];
  const naWoj = posortuj(zWoj.filter((p) => !p.powiat));
  return [...new Set([...naPowiat, ...naWoj])].filter(pasuje);
}
