import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { pozycjePrac } from "./pozycje";
import { aktualneStawki, progZKonfiguracji, zmianyStawek, type WierszStawki } from "./wybor";

/** Klucz Konfiguracja: próg odchylenia stawek instalatorów od cennika regionalnego (%). Brak/null = wyłączone. */
export const KLUCZ_PROGU = "cenniki.prog_odchylenia_proc";

const wybierz = { pozycja: { select: { klucz: true } }, wojewodztwo: { select: { nazwa: true } } } as const;

/** Kolejność historii: data obowiązywania, a przy remisie kolejność zapisu (nr). */
const KOLEJNOSC_ROSNACO = [{ obowiazujeOd: "asc" as const }, { nr: "asc" as const }];

type RekordStawki = {
  id: string; instalatorId: string | null; powiatId: string | null; kwotaBrutto: { toString(): string } | null;
  obowiazujeOd: Date; nr: number; demo: boolean; doWyjasnienia: boolean;
  pozycja: { klucz: string }; wojewodztwo: { nazwa: string } | null;
};

export const naWiersz = (r: RekordStawki): WierszStawki => ({
  id: r.id, pozycja: r.pozycja.klucz, instalatorId: r.instalatorId, woj: r.wojewodztwo?.nazwa ?? null, powiat: r.powiatId,
  kwota: r.kwotaBrutto == null ? null : Number(r.kwotaBrutto.toString()), obowiazujeOd: r.obowiazujeOd, nr: r.nr, demo: r.demo, doWyjasnienia: r.doWyjasnienia,
});

/**
 * Stawki potrzebne do wyceny w danym województwie: regionalne tego województwa oraz (gdy podano instalatora)
 * jego stawki ogólne i dla tego województwa. Bez bazy albo przy błędzie bazy: pusta lista → „wycena po kontakcie”.
 */
export async function stawkiDoWyceny(woj: string | null | undefined, instalatorId?: string | null): Promise<WierszStawki[]> {
  if (!bazaDostepna()) return [];
  const wWoj = woj ? [{ wojewodztwo: { nazwa: woj } }] : [];
  try {
    const rekordy = await db().stawkaPrac.findMany({
      where: {
        OR: [
          ...(woj ? [{ instalatorId: null, wojewodztwo: { nazwa: woj } }] : []),
          ...(instalatorId ? [{ instalatorId, OR: [{ wojewodztwoId: null }, ...wWoj] }] : []),
        ],
      },
      include: wybierz,
      orderBy: KOLEJNOSC_ROSNACO,
    });
    return rekordy.map(naWiersz);
  } catch (e) {
    console.error("Cenniki: błąd odczytu stawek z bazy", e);
    return [];
  }
}

/** Wszystkie wiersze (z historią) – dla paneli. */
export async function wszystkieStawki(filtr: { instalatorId?: string | null; tylkoInstalatorzy?: boolean } = {}): Promise<WierszStawki[]> {
  const where =
    filtr.tylkoInstalatorzy ? { instalatorId: { not: null } }
    : filtr.instalatorId !== undefined ? { instalatorId: filtr.instalatorId }
    : {};
  const rekordy = await db().stawkaPrac.findMany({ where, include: wybierz, orderBy: KOLEJNOSC_ROSNACO });
  return rekordy.map(naWiersz);
}

export interface ZakresStawek { instalatorId: string | null; wojewodztwoId: string | null; powiat: string | null }

export const normalizujPowiat = (p: string | null | undefined) => {
  const t = (p ?? "").trim().replace(/\s+/g, " ");
  return t ? t.toLocaleLowerCase("pl") : null;
};

/** Obecne kwoty (pozycjaId → kwota) w danym zakresie. */
async function obecneWZakresie(z: ZakresStawek): Promise<Record<string, number | null>> {
  const rekordy = await db().stawkaPrac.findMany({
    where: { instalatorId: z.instalatorId, wojewodztwoId: z.wojewodztwoId },
    include: { ...wybierz, pozycja: { select: { klucz: true, id: true } } },
    orderBy: KOLEJNOSC_ROSNACO,
  });
  const wiersze = rekordy
    .filter((r) => normalizujPowiat(r.powiatId) === z.powiat)
    .map((r) => ({ ...naWiersz(r), pozycja: r.pozycja.id }));
  return Object.fromEntries(aktualneStawki(wiersze).map((w) => [w.pozycja, w.kwota]));
}

/**
 * Zapis stawek z formularza: tylko zmienione pozycje, każda jako nowy wiersz (historia), plus wpis do LogAudytu.
 * Wyczyszczenie pola = nowy wiersz z kwotą null (usunięcie stawki).
 */
export async function zapiszStawki(z: ZakresStawek, wpisane: Record<string, string>, kto: { email: string; uid?: string }):
  Promise<{ ok: true; zmienione: number } | { ok: false; blad: string }> {
  const pozycje = await db().pozycjaPrac.findMany({ select: { id: true } });
  const znane = new Set(pozycje.map((p) => p.id));
  const tylkoZnane = Object.fromEntries(Object.entries(wpisane).filter(([id]) => znane.has(id)));
  const wynik = zmianyStawek(await obecneWZakresie(z), tylkoZnane);
  if (!wynik.ok) return wynik;
  if (wynik.zmiany.length === 0) return { ok: true, zmienione: 0 };
  const teraz = new Date();
  await db().$transaction([
    db().stawkaPrac.createMany({
      data: wynik.zmiany.map((zm) => ({
        pozycjaId: zm.pozycjaId, instalatorId: z.instalatorId, wojewodztwoId: z.wojewodztwoId, powiatId: z.powiat,
        kwotaBrutto: zm.po, obowiazujeOd: teraz, zmienil: kto.email,
      })),
    }),
    db().logAudytu.create({
      data: {
        akcja: z.instalatorId ? "cennik.instalatora.zmiana" : "cennik.regionalny.zmiana",
        obiekt: "StawkaPrac", obiektId: [z.instalatorId ?? "regionalny", z.wojewodztwoId ?? "ogolna", z.powiat ?? ""].join("|"),
        uzytkownikId: kto.uid, zmiany: { kto: kto.email, zakres: { ...z }, zmiany: wynik.zmiany },
      },
    }),
  ]);
  return { ok: true, zmienione: wynik.zmiany.length };
}

export async function progOdchylenia(): Promise<number | null> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_PROGU } });
  return progZKonfiguracji(k?.wartosc);
}

export type RegionInstalatora = { wojewodztwoId: string; nazwa: string; powiaty: string[]; calosc: boolean };

/** Regiony instalatora: obszary działania i przydziały (nazwy województw → powiaty; pusta lista = całe województwo). */
export async function regionyInstalatora(instalatorId: string): Promise<RegionInstalatora[]> {
  return (await regionyInstalatorow([instalatorId])).get(instalatorId) ?? [];
}

/** Regiony wielu instalatorów naraz – trzy zapytania niezależnie od liczby instalatorów. */
export async function regionyInstalatorow(ids: string[]): Promise<Map<string, RegionInstalatora[]>> {
  const wynik = new Map<string, RegionInstalatora[]>();
  if (ids.length === 0) return wynik;
  const [obszary, przydzialy, woj] = await Promise.all([
    db().obszarDzialania.findMany({ where: { instalatorId: { in: ids } } }),
    db().przydzial.findMany({ where: { instalatorId: { in: ids } } }),
    db().wojewodztwo.findMany(),
  ]);
  const nazwy = new Map(woj.map((w) => [w.id, w.nazwa]));
  const m = new Map<string, Map<string, { powiaty: Set<string>; calosc: boolean }>>();
  for (const o of [...obszary, ...przydzialy]) {
    const inst = m.get(o.instalatorId) ?? new Map<string, { powiaty: Set<string>; calosc: boolean }>();
    const e = inst.get(o.wojewodztwoId) ?? { powiaty: new Set<string>(), calosc: false };
    const p = normalizujPowiat(o.powiatId);
    if (p) e.powiaty.add(p); else e.calosc = true;
    inst.set(o.wojewodztwoId, e);
    m.set(o.instalatorId, inst);
  }
  for (const id of ids) {
    wynik.set(id, [...(m.get(id)?.entries() ?? [])]
      .map(([wid, e]) => ({ wojewodztwoId: wid, nazwa: nazwy.get(wid) ?? wid, powiaty: [...e.powiaty].sort((a, b) => a.localeCompare(b, "pl")), calosc: e.calosc }))
      .sort((a, b) => a.nazwa.localeCompare(b.nazwa, "pl")));
  }
  return wynik;
}

/** Pozycje prac z bazy w kolejności słownika. */
export async function pozycjeZBazy() {
  const kolejnosc = (k: string) => { const i = pozycjePrac.findIndex((p) => p.klucz === k); return i < 0 ? 999 : i; };
  const lista = await db().pozycjaPrac.findMany();
  return lista.sort((a, b) => kolejnosc(a.klucz) - kolejnosc(b.klucz) || a.nazwa.localeCompare(b.nazwa, "pl"));
}

/** Historia jednej pozycji w zakresie (najnowsze pierwsze). */
export async function historiaStawki(pozycjaId: string, z: ZakresStawek) {
  const rekordy = await db().stawkaPrac.findMany({
    where: { pozycjaId, instalatorId: z.instalatorId, wojewodztwoId: z.wojewodztwoId },
    orderBy: [{ obowiazujeOd: "desc" }, { nr: "desc" }],
  });
  return rekordy.filter((r) => normalizujPowiat(r.powiatId) === z.powiat);
}
