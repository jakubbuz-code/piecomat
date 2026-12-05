import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { EtapSciezki } from "./lejek";

/** Zapis zdarzenia ścieżki (bez danych osobowych). Błąd zapisu statystyki nigdy nie przerywa procesu klienta. */
export async function zapiszZdarzenie(etap: EtapSciezki, d: { kategoria?: string | null; wojewodztwo?: string | null } = {}, tx?: Prisma.TransactionClient) {
  try {
    await (tx ?? db()).zdarzenieSciezki.create({ data: { etap, kategoria: d.kategoria?.slice(0, 60) || null, wojewodztwo: d.wojewodztwo?.slice(0, 60) || null } });
  } catch (e) {
    if (tx) throw e;
    console.error("Zdarzenie ścieżki:", e instanceof Error ? e.message : e);
  }
}

export async function liczbyEtapow(od: Date, doWyl: Date) {
  const g = await db().zdarzenieSciezki.groupBy({ by: ["etap"], where: { kiedy: { gte: od, lt: doWyl } }, _count: { _all: true } });
  return Object.fromEntries(g.map((x) => [x.etap, x._count._all])) as Partial<Record<EtapSciezki, number>>;
}
