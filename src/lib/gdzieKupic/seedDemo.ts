/**
 * Wgranie ofert pokazowych do bazy (staging, DEMO_MODE=true): 3 fikcyjne sklepy i oferty dla produktów DemoTherm z ceną.
 * Idempotentne – ponowne uruchomienie odświeża ceny i datę aktualizacji. Bez „server-only”: używane z seeda (tsx).
 */
import type { PrismaClient } from "@/generated/prisma/client";
import { produkty } from "@/lib/demo/katalog";
import { ofertyPokazowe, SKLEPY_POKAZOWE, WAZNOSC_DEMO_GODZIN } from "./demo";
import { historiaPokazowa } from "./historia";

export async function wgrajOfertyPokazowe(p: PrismaClient, teraz: Date = new Date()): Promise<number> {
  const ids: string[] = [];
  for (const s of SKLEPY_POKAZOWE) {
    const z = await p.zrodloOfert.upsert({
      where: { sklep: s.sklep },
      create: { sklep: s.sklep, rodzaj: "RECZNE", demo: true, waznoscGodzin: WAZNOSC_DEMO_GODZIN, notatka: "Sklep fikcyjny – oferty pokazowe, ceny wyliczone z pokazowych cen DemoTherm." },
      update: {},
    });
    ids.push(z.id);
  }
  const wBazie = await p.produkt.findMany({ where: { demo: true, slug: { in: produkty.map((x) => x.slug) } }, select: { id: true, slug: true } });
  let n = 0;
  for (const pr of produkty) {
    const id = wBazie.find((x) => x.slug === pr.slug)?.id;
    if (!id) continue;
    for (const [i, o] of ofertyPokazowe(pr, teraz).entries()) {
      const dane = { produktId: id, url: o.url, cenaBrutto: o.cenaBrutto, kosztDostawy: o.kosztDostawy, dostawaOpis: o.dostawaOpis, dostepnosc: o.dostepnosc, aktualizacja: teraz, aktywna: true, demo: true };
      await p.ofertaSklepu.upsert({ where: { zrodloId_klucz: { zrodloId: ids[i], klucz: pr.slug } }, create: { zrodloId: ids[i], klucz: pr.slug, ...dane }, update: dane });
      n++;
    }
    // Historia ceny pokazowa (30 dni, stały wzór, demo = true) – do podglądu wykresu na karcie modelu.
    const najtansza = Math.min(...ofertyPokazowe(pr, teraz).map((o) => o.cenaBrutto));
    if (Number.isFinite(najtansza)) {
      for (const h of historiaPokazowa(najtansza, teraz)) {
        const dane = { najnizsza: h.najnizsza, liczbaSklepow: h.liczbaSklepow, demo: true, aktualizacja: teraz };
        await p.cenaOfertDzienna.upsert({ where: { produktId_dzien: { produktId: id, dzien: h.dzien } }, create: { produktId: id, dzien: h.dzien, ...dane }, update: dane });
      }
    }
  }
  await p.zrodloOfert.updateMany({ where: { id: { in: ids } }, data: { ostatniImport: teraz } });
  return n;
}
