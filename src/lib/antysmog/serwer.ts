import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { parsujTresc, type WierszRegulyAntysmogowej } from "./reguly";

/**
 * Reguły antysmogowe (wszystkie wersje) – dla województwa albo wszystkie (panel).
 * Bez bazy albo przy błędzie: pusta lista → „brak reguły”.
 */
export async function regulyAntysmogowe(woj?: string | null): Promise<WierszRegulyAntysmogowej[]> {
  if (!bazaDostepna()) return [];
  if (woj === null || woj === "") return [];
  try {
    const rekordy = await db().regulaAntysmogowa.findMany({
      where: woj ? { wojewodztwo: { nazwa: woj } } : {},
      include: { wojewodztwo: { select: { nazwa: true } } },
      orderBy: [{ grupa: "asc" }, { wersja: "desc" }],
    });
    return rekordy.map((r) => ({
      id: r.id, grupa: r.grupa, wersja: r.wersja, woj: r.wojewodztwo.nazwa, gmina: r.gmina, tresc: parsujTresc(r.tresc),
      obowiazujeOd: r.obowiazujeOd, obowiazujeDo: r.obowiazujeDo, zmienil: r.zmienil, utworzono: r.utworzono, demo: r.demo,
    }));
  } catch (e) {
    console.error("Antysmog: błąd odczytu reguł z bazy", e);
    return [];
  }
}
