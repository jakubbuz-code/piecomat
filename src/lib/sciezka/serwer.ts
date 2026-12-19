import "server-only";
import { db } from "@/lib/db";
import { WZOR_PRZEBIEGU, type EtapSciezki, type WierszLiczbLejka } from "./lejek";

/**
 * Zapis zdarzenia ścieżki (bez danych osobowych). Zawsze poza transakcją procesu (po jej zatwierdzeniu):
 * błąd zapisu statystyki nigdy nie przerywa ani nie cofa procesu klienta.
 */
export async function zapiszZdarzenie(etap: EtapSciezki, d: { kategoria?: string | null; wojewodztwo?: string | null; krok?: number | null; przebieg?: string | null; kanal?: string | null } = {}) {
  try {
    await db().zdarzenieSciezki.create({
      data: {
        etap, kategoria: d.kategoria?.slice(0, 60) || null, wojewodztwo: d.wojewodztwo?.slice(0, 60) || null,
        krok: d.krok ?? null, przebieg: d.przebieg && WZOR_PRZEBIEGU.test(d.przebieg) ? d.przebieg : null, kanal: d.kanal?.slice(0, 30) || null,
      },
    });
  } catch (e) {
    console.error("Zdarzenie ścieżki:", e instanceof Error ? e.message : e);
  }
}

export async function liczbyEtapow(od: Date, doWyl: Date) {
  const g = await db().zdarzenieSciezki.groupBy({ by: ["etap"], where: { kiedy: { gte: od, lt: doWyl } }, _count: { _all: true } });
  return Object.fromEntries(g.map((x) => [x.etap, x._count._all])) as Partial<Record<EtapSciezki, number>>;
}

/**
 * Liczby do raportu lejka strony: zdarzenia i unikalne przebiegi per etap (i krok przewodnika).
 * Zdarzenia bez przebiegu (np. zapisane przed 12.12) liczą się jako osobne przebiegi.
 */
export async function liczbyLejka(od: Date, doWyl: Date): Promise<WierszLiczbLejka[]> {
  const w = await db().$queryRaw<{ etap: EtapSciezki; krok: number | null; zdarzenia: bigint; przebiegi: bigint }[]>`
    SELECT "etap"::text AS etap, "krok", COUNT(*) AS zdarzenia,
           COUNT(DISTINCT "przebieg") + COUNT(*) FILTER (WHERE "przebieg" IS NULL) AS przebiegi
    FROM "ZdarzenieSciezki" WHERE "kiedy" >= ${od} AND "kiedy" < ${doWyl}
    GROUP BY "etap", "krok"`;
  return w.map((x) => ({ etap: x.etap, krok: x.krok, zdarzenia: Number(x.zdarzenia), przebiegi: Number(x.przebiegi) }));
}

/** Zapytania w okresie wg kanału pierwszego dotyku (atrybucja zapisana przy zapytaniu). */
export async function zapytaniaWgKanalu(od: Date, doWyl: Date): Promise<{ kanal: string; zapytania: number; przyjete: number }[]> {
  const w = await db().$queryRaw<{ kanal: string | null; zapytania: bigint; przyjete: bigint }[]>`
    SELECT "atrybucja"->>'kanal' AS kanal, COUNT(*) AS zapytania, COUNT("przyjeto") AS przyjete
    FROM "Zapytanie" WHERE "utworzono" >= ${od} AND "utworzono" < ${doWyl} AND "demo" = false
    GROUP BY 1 ORDER BY 2 DESC`;
  return w.map((x) => ({ kanal: x.kanal ?? "nieznany", zapytania: Number(x.zapytania), przyjete: Number(x.przyjete) }));
}
