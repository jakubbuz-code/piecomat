import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { trybDemo } from "@/lib/demo/tryb";
import { grupyWspolczynnikow, parsujZapis, wspolczynnikiPokazowe, zbudujWspolczynniki, type WspolczynnikiDoboru, type ZapisWspolczynnika } from "./wspolczynniki";
import { parsujSchemat, regulySchematowPokazowe, type RegulaSchematu } from "./schematy";

/** Zapisy grup `dobor.*` z tabeli Konfiguracja (klucz → zapis). */
export async function zapisyWspolczynnikow(): Promise<Record<string, ZapisWspolczynnika & { zatwierdzil: string | null; zmieniono: Date }>> {
  const wiersze = await db().konfiguracja.findMany({ where: { klucz: { in: grupyWspolczynnikow.map((g) => g.klucz) } } });
  return Object.fromEntries(wiersze.map((w) => [w.klucz, { ...parsujZapis(w.wartosc), zatwierdzil: w.zatwierdzil, zmieniono: w.zmieniono }]));
}

/**
 * Współczynniki doboru: z bazy tylko wartości zatwierdzone (zatwierdzil ≠ null).
 * Bez bazy (podgląd fazy A) – wartości pokazowe z oznaczeniem „demo”. Błąd bazy – brak wartości („do weryfikacji”).
 */
export async function wspolczynnikiDoboru(): Promise<WspolczynnikiDoboru> {
  // Wartości pokazowe tylko w trybie demo (AUD-068); bez bazy i bez DEMO_MODE – brak wartości („do weryfikacji”).
  if (!bazaDostepna()) return trybDemo() ? wspolczynnikiPokazowe() : zbudujWspolczynniki({}, false);
  try {
    const zapisy = await zapisyWspolczynnikow();
    const zatwierdzone = Object.fromEntries(Object.entries(zapisy).map(([k, z]) => [k, z.zatwierdzil ? z : { ...z, wartosc: null }]));
    return zbudujWspolczynniki(zatwierdzone, false);
  } catch (e) {
    console.error("Silnik doboru: błąd odczytu współczynników z bazy", e);
    return zbudujWspolczynniki({}, false);
  }
}

/** Wszystkie schematy producentów (panel nadzoru). */
export async function wszystkieSchematy(): Promise<RegulaSchematu[]> {
  const rekordy = await db().schematProducenta.findMany({ orderBy: [{ producent: "asc" }, { nazwa: "asc" }] });
  return rekordy.map(parsujSchemat);
}

/**
 * Schematy do doboru: z bazy (silnik i tak użyje tylko zatwierdzonych). Bez bazy – pokazowe schematy fazy A.
 * Błąd bazy – pusta lista (osprzęt „do weryfikacji”, bez automatycznego zestawu).
 */
export async function schematyDoDoboru(): Promise<RegulaSchematu[]> {
  if (!bazaDostepna()) return trybDemo() ? regulySchematowPokazowe : [];
  try {
    return await wszystkieSchematy();
  } catch (e) {
    console.error("Silnik doboru: błąd odczytu schematów z bazy", e);
    return [];
  }
}
