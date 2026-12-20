import "server-only";
import { cache } from "react";
import { bazaDostepna, db } from "@/lib/db";
import { lokalizacjaZKodu as lokalizacjaDemo } from "@/lib/demo/regiony";
import { konfliktyKodow, normalizujKod, type BladWiersza, type KonfliktKodu, type Lokalizacja, type WierszKodu } from "./kody";

export type { Lokalizacja } from "./kody";

/** Pokazowe mapowanie kilku kodów działa tylko bez bazy albo w DEMO_MODE przy pustej tabeli kodów. */
const trybDemo = () => process.env.DEMO_MODE === "true";

const liczbaKodow = cache(async () => db().kodPocztowy.count());

/**
 * Lokalizacja z kodu pocztowego: tabela KodPocztowy → Gmina → Powiat → Województwo (TERYT).
 * Kod nieznany = null: zapytanie trafia do kolejki ręcznej, wycena pokazuje „wycena po kontakcie”. Niczego nie zgadujemy.
 */
export const lokalizacja = cache(async (kodWejscie: string): Promise<Lokalizacja | null> => {
  const kod = normalizujKod(kodWejscie ?? "");
  if (!kod) return null;
  if (!bazaDostepna()) return demoTylkoZnane(kod);
  const wpis = await db().kodPocztowy.findUnique({ where: { kod } });
  if (wpis) {
    const g = await db().gmina.findUnique({ where: { id: wpis.gminaId }, include: { powiat: { include: { wojewodztwo: true } } } });
    if (g) return { kod, wojewodztwo: g.powiat.wojewodztwo.nazwa, powiat: g.powiat.nazwa, gmina: g.nazwa, strefa: g.strefaKlimatyczna, demo: false };
  }
  if (trybDemo() && (await liczbaKodow()) === 0) return demoTylkoZnane(kod);
  return null;
});

/** Pokazowe kody: tylko te z listy demo (bez domyślnego województwa dla nieznanych kodów). */
function demoTylkoZnane(kod: string): Lokalizacja | null {
  const l = lokalizacjaDemo(kod);
  return l && !l.powiat.includes("(demo)") ? l : null;
}

export interface WynikImportuKodow {
  zapisano: number; gminy: number; powiaty: number; bledy: BladWiersza[];
  /** Kody z różnymi TERYT w pliku – niemapowane (null → kolejka ręczna); usunięte ze słownika, jeśli były. */
  konflikty: KonfliktKodu[]; usunietoKonfliktowych: number;
}

/** Podgląd importu bez zapisu: liczby, błędy wierszy (z numerem linii pliku) i konflikty kodów. */
export async function podgladImportuKodow(wiersze: WierszKodu[], bledyParsowania: BladWiersza[] = []) {
  const p = await przygotujImport(wiersze, bledyParsowania);
  const istniejace = p.konflikty.length ? await db().kodPocztowy.count({ where: { kod: { in: p.konflikty.map((k) => k.kod) } } }) : 0;
  return { doZapisu: p.kody.length, gminy: p.gminy.size, powiaty: p.powiaty.size, bledy: p.bledy, konflikty: p.konflikty, istniejaceKonfliktowe: istniejace };
}

async function przygotujImport(wiersze: WierszKodu[], bledyParsowania: BladWiersza[]) {
  const woj = new Map((await db().wojewodztwo.findMany()).map((w) => [w.id, w.nazwa.toLowerCase()]));
  const bledy = [...bledyParsowania];
  const powiaty = new Map<string, { nazwa: string; woj: string }>();
  const gminy = new Map<string, { nazwa: string; powiat: string; strefa: number | null }>();
  const kody: { kod: string; gminaId: string }[] = [];
  const poprawne: WierszKodu[] = [];
  for (const [i, w] of wiersze.entries()) {
    const idWoj = w.terytGminy.slice(0, 2);
    if (woj.get(idWoj) !== w.wojewodztwo) { bledy.push({ wiersz: w.linia ?? i + 2, blad: `Województwo „${w.wojewodztwo}” nie zgadza się z kodem TERYT ${idWoj}.` }); continue; }
    poprawne.push(w);
  }
  const { jednoznaczne, konflikty } = konfliktyKodow(poprawne);
  // Gminy i powiaty z całego pliku (także z wierszy konfliktowych) – sam kod pozostaje niemapowany.
  for (const w of poprawne) {
    const idPow = w.terytGminy.slice(0, 4);
    powiaty.set(idPow, { nazwa: w.powiat, woj: w.terytGminy.slice(0, 2) });
    gminy.set(w.terytGminy, { nazwa: w.gmina, powiat: idPow, strefa: w.strefa });
  }
  for (const w of jednoznaczne) kody.push({ kod: w.kod, gminaId: w.terytGminy });
  bledy.sort((a, b) => a.wiersz - b.wiersz);
  return { bledy, powiaty, gminy, kody, konflikty };
}

/**
 * Import słownika kodów (upsert). Województwo sprawdzane z kodem TERYT – niezgodność = błąd wiersza.
 * Kod z różnymi TERYT w pliku = konflikt: nie jest mapowany, a wcześniejsze mapowanie tego kodu jest usuwane.
 */
export async function importujKody(wiersze: WierszKodu[], bledyParsowania: BladWiersza[] = []): Promise<WynikImportuKodow> {
  const { bledy, powiaty, gminy, kody, konflikty } = await przygotujImport(wiersze, bledyParsowania);
  const usunieto = await db().$transaction(async (tx) => {
    for (const [id, p] of powiaty) await tx.powiat.upsert({ where: { id }, update: { nazwa: p.nazwa }, create: { id, nazwa: p.nazwa, wojewodztwoId: p.woj } });
    for (const [id, g] of gminy) {
      // Strefa tylko gdy podana w pliku – pusta wartość nie kasuje wcześniej wpisanej.
      await tx.gmina.upsert({ where: { id }, update: { nazwa: g.nazwa, powiatId: g.powiat, ...(g.strefa != null ? { strefaKlimatyczna: g.strefa } : {}) }, create: { id, nazwa: g.nazwa, powiatId: g.powiat, strefaKlimatyczna: g.strefa } });
    }
    for (const k of kody) await tx.kodPocztowy.upsert({ where: { kod: k.kod }, update: { gminaId: k.gminaId }, create: k });
    return konflikty.length ? (await tx.kodPocztowy.deleteMany({ where: { kod: { in: konflikty.map((k) => k.kod) } } })).count : 0;
  }, { timeout: 600_000 });
  return { zapisano: kody.length, gminy: gminy.size, powiaty: powiaty.size, bledy, konflikty, usunietoKonfliktowych: usunieto };
}

export async function statystykiRegionow() {
  const [kody, gminy, bezStrefy, powiaty] = await Promise.all([
    db().kodPocztowy.count(), db().gmina.count(), db().gmina.count({ where: { strefaKlimatyczna: null } }), db().powiat.count(),
  ]);
  return { kody, gminy, bezStrefy, powiaty };
}

/** Słownik powiatów (TERYT) do ręcznego wyboru, gdy kodu nie ma w bazie. Pusty, dopóki słownik nie jest wgrany. */
export const listaPowiatow = cache(async (): Promise<{ id: string; nazwa: string; wojewodztwo: string }[]> => {
  if (!bazaDostepna()) return [];
  const p = await db().powiat.findMany({ orderBy: [{ wojewodztwo: { nazwa: "asc" } }, { nazwa: "asc" }], select: { id: true, nazwa: true, wojewodztwo: { select: { nazwa: true } } } });
  return p.map((x) => ({ id: x.id, nazwa: x.nazwa, wojewodztwo: x.wojewodztwo.nazwa }));
});
