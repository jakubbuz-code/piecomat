import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { rekomendowanyInstalator as rekomendowanyDemo } from "@/lib/demo/operacje";
import { firmyBezSrodkow } from "@/lib/portfel/serwer";
import { ulozKolejke } from "./kolejka";

/**
 * Kolejka instalatorów z bazy (tabela Przydzial). Przydział na powiat zapisany nazwą powiatu
 * do czasu importu słownika TERYT powiatów.
 */
export async function kolejkaZBazy(woj: string | null, powiat: string | null, kategoria: string | null): Promise<string[]> {
  if (!woj) return [];
  const [przydzialy, instalatorzy, bezSrodkow] = await Promise.all([
    db().przydzial.findMany({ include: { wojewodztwo: true } }),
    db().instalator.findMany({ select: { id: true, aktywny: true, wstrzymany: true, kategorie: true, zablokowanoPrzydzialy: true } }),
    firmyBezSrodkow(),
  ]);
  // Portfel (15i): firma bez środków na płatne zapytanie nie dostaje nowych – zapytanie trafia do kolejnej.
  return ulozKolejke(
    przydzialy.map((p) => ({ instalatorId: p.instalatorId, woj: p.wojewodztwo.nazwa, powiat: p.powiatId, kolejnosc: p.kolejnosc })),
    // Połączenia pomostowe: firma zablokowana po sprzecznościach nie dostaje nowych przydziałów (jak wstrzymana).
    instalatorzy.filter((i) => !bezSrodkow.has(i.id)).map((i) => ({ ...i, wstrzymany: i.wstrzymany || !!i.zablokowanoPrzydzialy })), woj, powiat, kategoria,
  );
}

export interface RekomendowanyInstalator { id: string; nazwa: string; miasto: string | null; demo: boolean }

/**
 * Rekomendowany instalator dla powiatu (sekcja 12): pierwszy z kolejki przydziałów (powiat nadpisuje województwo),
 * aktywny, niewstrzymany, z kategorią. Reklamy i płatne wyróżnienia nie mają tu wpływu (zasada 6).
 */
export async function rekomendowanyInstalator(woj: string | null, powiat: string | null, kategoria: string | null): Promise<RekomendowanyInstalator | null> {
  if (!bazaDostepna()) {
    const d = woj ? rekomendowanyDemo(woj, powiat ?? "", kategoria ?? undefined) : null;
    return d ? { id: d.id, nazwa: d.nazwa, miasto: d.miasto, demo: true } : null;
  }
  const [id] = await kolejkaZBazy(woj, powiat, kategoria);
  if (!id) return null;
  const i = await db().instalator.findUnique({ where: { id }, select: { id: true, nazwa: true, adres: true, demo: true } });
  return i ? { id: i.id, nazwa: i.nazwa, miasto: i.adres, demo: i.demo } : null;
}
