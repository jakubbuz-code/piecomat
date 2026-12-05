import "server-only";
import { db } from "@/lib/db";
import { ulozKolejke } from "./kolejka";

/**
 * Kolejka instalatorów z bazy (tabela Przydzial). Przydział na powiat zapisany nazwą powiatu
 * do czasu importu słownika TERYT powiatów.
 */
export async function kolejkaZBazy(woj: string | null, powiat: string | null, kategoria: string | null): Promise<string[]> {
  if (!woj) return [];
  const [przydzialy, instalatorzy] = await Promise.all([
    db().przydzial.findMany({ include: { wojewodztwo: true } }),
    db().instalator.findMany({ select: { id: true, aktywny: true, wstrzymany: true, kategorie: true } }),
  ]);
  return ulozKolejke(
    przydzialy.map((p) => ({ instalatorId: p.instalatorId, woj: p.wojewodztwo.nazwa, powiat: p.powiatId, kolejnosc: p.kolejnosc })),
    instalatorzy, woj, powiat, kategoria,
  );
}
