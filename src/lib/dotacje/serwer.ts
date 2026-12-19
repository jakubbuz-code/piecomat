import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { PROGRAM, parsujDaneReguly, regulaNaDzien, type RegulaDotacjiWiersz } from "./reguly";

type Rekord = { id: string; wersja: number; dane: unknown; obowiazujeOd: Date | null; obowiazujeDo: Date | null; zatwierdzil: string | null; demo: boolean };

const naWiersz = (r: Rekord): RegulaDotacjiWiersz => ({
  id: r.id, wersja: r.wersja, dane: parsujDaneReguly(r.dane), obowiazujeOd: r.obowiazujeOd, obowiazujeDo: r.obowiazujeDo, zatwierdzil: r.zatwierdzil, demo: r.demo,
});

/** Wszystkie wersje reguł programu (od najnowszej). Bez bazy albo przy błędzie: pusta lista → „do weryfikacji”. */
export async function wersjeRegulDotacji(): Promise<(RegulaDotacjiWiersz & { utworzono: Date; notatka: string | null })[]> {
  if (!bazaDostepna()) return [];
  try {
    const rekordy = await db().regulaDotacji.findMany({ where: { program: PROGRAM }, orderBy: { wersja: "desc" } });
    return rekordy.map((r) => ({ ...naWiersz(r), utworzono: r.utworzono, notatka: r.notatka }));
  } catch (e) {
    console.error("Dotacje: błąd odczytu reguł z bazy", e);
    return [];
  }
}

/** Reguła obowiązująca w danym dniu (domyślnie dziś) albo null. */
export async function regulaDotacjiNaDzien(data = new Date()): Promise<RegulaDotacjiWiersz | null> {
  return regulaNaDzien(await wersjeRegulDotacji(), data);
}
