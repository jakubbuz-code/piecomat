import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { MB, oczyscNazwe } from "@/lib/pliki/sygnatury";
import type { Sesja } from "@/lib/sesja";
import { bomUtf16, dekoduj, parsujCsv, wykryjSeparator, type Kodowanie, type Rekord, type Separator } from "./csv";
import { budujRaport, skrotRaportu, zbudujIndeks, type RaportImportu } from "./dopasowanie";
import { schematProfilu, type Profil } from "./mapowanie";
import { KLUCZ_VAT, cenaSprzedazy, vatZKonfiguracji, type CenaSprzedazy, type WierszMarzy } from "./ceny";

export const LIMIT_CENNIKA = 5 * MB;
export const MAKS_WIERSZY = 50_000;
const ROZSZERZENIA = /\.(csv|txt)$/i;

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };
const kto = (s: Sesja) => s.email;

/** Profil z bazy → obiekt zwalidowany (stare / ręcznie zmienione wpisy nie przejdą bez błędu). */
export function profilZBazy(p: { nazwa: string; kodowanie: string; separator: string; dziesietny: string; naglowek: boolean; pominWierszy: number; kolumny: unknown }): Profil | null {
  const r = schematProfilu.safeParse({ ...p, kolumny: p.kolumny ?? {} });
  return r.success ? r.data : null;
}

/**
 * Sprawdzenie pliku cennika: rozszerzenie, rozmiar, brak bajtów zerowych (plik binarny, np. XLSX zapisany jako .csv).
 * Plik z BOM UTF-16 ma bajty zerowe z natury (znaki ASCII) – wtedy tego testu nie robimy.
 */
export function sprawdzPlikCennika(nazwa: string, bajty: Uint8Array): string | null {
  const n = oczyscNazwe(nazwa);
  if (!ROZSZERZENIA.test(n)) return `${n}: dozwolone pliki .csv albo .txt (eksport z arkusza jako CSV).`;
  if (bajty.length === 0) return `${n}: plik jest pusty.`;
  if (bajty.length > LIMIT_CENNIKA) return `${n}: plik większy niż ${LIMIT_CENNIKA / MB} MB.`;
  if (!bomUtf16(bajty) && bajty.subarray(0, 64 * 1024).includes(0)) return `${n}: to nie jest plik tekstowy CSV (np. XLSX) – zapisz arkusz jako CSV.`;
  return null;
}

async function indeks(hurtowniaId: string) {
  const [produkty, reczne] = await Promise.all([
    db().produkt.findMany({ where: { OR: [{ ean: { not: null } }, { kodProducenta: { not: null } }] }, select: { id: true, ean: true, kodProducenta: true } }),
    db().powiazanieHurtowni.findMany({ where: { hurtowniaId }, select: { klucz: true, produktId: true } }),
  ]);
  return zbudujIndeks(produkty, reczne);
}

const liczniki = (r: RaportImportu) => ({ dopasowane: r.dopasowane.length, nowe: r.nowe.length, bledy: r.bledy.length + (r.brakKolumn.length ? 1 : 0) });
const SEP: Record<string, Separator> = { ";": ";", ",": ",", tab: "\t" };

/** Wczytanie pliku → import w stanie PODGLAD (ceny NIE są jeszcze zapisane). */
export async function wczytajCennik(a: { plik: File; hurtowniaId: string; profilId: string; obowiazujeOd: Date; sesja: Sesja }): Promise<Wynik<{ id: string }>> {
  const h = await db().hurtownia.findUnique({ where: { id: a.hurtowniaId } });
  if (!h) return { ok: false, blad: "Nie znaleziono hurtowni." };
  const pr = await db().profilMapowania.findFirst({ where: { id: a.profilId, hurtowniaId: h.id } });
  const profil = pr && profilZBazy(pr);
  if (!pr || !profil) return { ok: false, blad: "Wybierz poprawny profil mapowania tej hurtowni." };
  if (a.plik.size > LIMIT_CENNIKA) return { ok: false, blad: `Plik większy niż ${LIMIT_CENNIKA / MB} MB.` };
  const bajty = new Uint8Array(await a.plik.arrayBuffer());
  const blad = sprawdzPlikCennika(a.plik.name, bajty);
  if (blad) return { ok: false, blad };

  const dek = dekoduj(bajty, profil.kodowanie === "auto" ? "auto" : (profil.kodowanie as Kodowanie));
  const separator = profil.separator === "auto" ? wykryjSeparator(dek.tekst) : SEP[profil.separator];
  const p = parsujCsv(dek.tekst, separator);
  if (p.rekordy.length > MAKS_WIERSZY + 1 + profil.pominWierszy) return { ok: false, blad: `Za dużo wierszy (maks. ${MAKS_WIERSZY.toLocaleString("pl-PL")}). Podziel plik.` };
  if (!p.rekordy.length) return { ok: false, blad: "Plik nie zawiera wierszy." };
  const raport = budujRaport(p.rekordy, p.bledy, profil, await indeks(h.id));
  const im = await db().$transaction(async (tx) => {
    const r = await tx.importCennika.create({
      data: {
        hurtowniaId: h.id, profilId: pr.id, plikNazwa: oczyscNazwe(a.plik.name), plikSha256: createHash("sha256").update(bajty).digest("hex"), rozmiar: bajty.length,
        kodowanie: dek.kodowanie + (dek.bom ? " (BOM)" : ""), separator: separator === "\t" ? "tab" : separator,
        surowe: p.rekordy as unknown as Prisma.InputJsonValue, raport: raport as unknown as Prisma.InputJsonValue, wierszy: p.rekordy.length,
        ...liczniki(raport), obowiazujeOd: a.obowiazujeOd, utworzyl: kto(a.sesja), demo: h.demo,
      },
    });
    await tx.logAudytu.create({ data: { akcja: "cennikHurtowni.wczytanie", obiekt: "ImportCennika", obiektId: r.id, uzytkownikId: a.sesja.uid, zmiany: { kto: kto(a.sesja), hurtownia: h.nazwa, plik: r.plikNazwa, sha256: r.plikSha256, ...liczniki(raport) } } });
    return r;
  }, { timeout: 60_000 });
  return { ok: true, id: im.id };
}

/** Ponowne przeliczenie podglądu z bieżącym profilem i powiązaniami (po zmianie profilu albo ręcznym dopasowaniu). */
export async function przeliczImport(id: string, tx: Prisma.TransactionClient | null = null): Promise<Wynik<{ raport: RaportImportu }>> {
  const k = tx ?? db();
  const im = await k.importCennika.findUnique({ where: { id }, include: { profil: true } });
  if (!im) return { ok: false, blad: "Nie znaleziono importu." };
  if (im.status !== "PODGLAD") return { ok: false, blad: "Import jest już zamknięty." };
  const profil = im.profil && profilZBazy(im.profil);
  if (!profil) return { ok: false, blad: "Profil mapowania importu jest niepoprawny albo usunięty." };
  const raport = budujRaport(im.surowe as unknown as Rekord[], [], profil, await indeks(im.hurtowniaId));
  // Błędy parsowania (niezamknięty cudzysłów) były zapisane przy wczytaniu – przenosimy je.
  const stare = ((im.raport as unknown as RaportImportu | null)?.bledy ?? []).filter((b) => b.powod.startsWith("Niezamknięty"));
  raport.bledy = [...stare, ...raport.bledy].sort((a, b) => a.l - b.l);
  // Tylko import nadal w podglądzie – równoległe zatwierdzenie / odrzucenie nie zostanie nadpisane starym raportem.
  const z = await k.importCennika.updateMany({ where: { id, status: "PODGLAD" }, data: { raport: raport as unknown as Prisma.InputJsonValue, ...liczniki(raport) } });
  if (!z.count) return { ok: false, blad: "Import jest już zamknięty." };
  return { ok: true, raport };
}

export const PODGLAD_NIEAKTUALNY = "Podgląd jest nieaktualny – odśwież i sprawdź ponownie";

/**
 * Zatwierdzenie: NOWE wiersze Cena (historia – nic nie jest nadpisywane) dla dopasowanych pozycji.
 * skrot = skrotRaportu() raportu oglądanego przez użytkownika; po przeliczeniu musi się zgadzać.
 */
export async function zatwierdzImport(id: string, s: Sesja, skrot: string): Promise<Wynik<{ zapisane: number }>> {
  return db().$transaction(async (tx) => {
    // Blokada wiersza: dwa równoległe zatwierdzenia nie zapiszą cen dwa razy.
    const zablokowane = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "ImportCennika" WHERE id = ${id} AND status = 'PODGLAD' FOR UPDATE`;
    if (!zablokowane.length) return { ok: false as const, blad: "Import nie czeka na zatwierdzenie (mógł zostać już zatwierdzony lub odrzucony)." };
    const p = await przeliczImport(id, tx);
    if (!p.ok) return p;
    // Przeliczony raport zostaje zapisany (commit), więc po odświeżeniu użytkownik widzi aktualny stan.
    if (!skrot || skrot !== skrotRaportu(p.raport)) return { ok: false as const, blad: PODGLAD_NIEAKTUALNY };
    if (p.raport.brakKolumn.length) return { ok: false as const, blad: "Profil nie pasuje do pliku (brak kolumn). Popraw profil i przelicz." };
    if (!p.raport.dopasowane.length) return { ok: false as const, blad: "Brak dopasowanych pozycji – nie ma czego zapisać." };
    const im = await tx.importCennika.findUniqueOrThrow({ where: { id }, include: { hurtownia: true } });
    await tx.cena.createMany({
      data: p.raport.dopasowane.map((d) => ({
        produktId: d.produktId, zakupNetto: d.cena, zrodlo: `hurtownia:${im.hurtownia.nazwa}`, obowiazujeOd: im.obowiazujeOd,
        hurtowniaId: im.hurtowniaId, importId: im.id, dostepnosc: d.dostepnosc, jednostka: d.jednostka, kodHurtowni: d.klucz, autor: kto(s), demo: im.demo,
      })),
    });
    await tx.importCennika.update({ where: { id }, data: { status: "ZATWIERDZONY", zdecydowal: kto(s), zdecydowano: new Date() } });
    await tx.logAudytu.create({ data: { akcja: "cennikHurtowni.zatwierdzenie", obiekt: "ImportCennika", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: kto(s), hurtownia: im.hurtownia.nazwa, zapisaneCeny: p.raport.dopasowane.length, nowe: p.raport.nowe.length, bledy: p.raport.bledy.length, obowiazujeOd: im.obowiazujeOd.toISOString() } } });
    return { ok: true as const, zapisane: p.raport.dopasowane.length };
  }, { timeout: 60_000 });
}

export async function odrzucImport(id: string, s: Sesja): Promise<Wynik> {
  const r = await db().importCennika.updateMany({ where: { id, status: "PODGLAD" }, data: { status: "ODRZUCONY", zdecydowal: kto(s), zdecydowano: new Date() } });
  if (!r.count) return { ok: false, blad: "Import nie czeka na decyzję." };
  await db().logAudytu.create({ data: { akcja: "cennikHurtowni.odrzucenie", obiekt: "ImportCennika", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: kto(s) } } });
  return { ok: true };
}

/** Ręczne dopasowanie wiersza (klucz EAN / kod) do produktu – zapamiętane dla hurtowni. */
export async function powiazRecznie(importId: string, klucz: string, produktSlug: string, s: Sesja): Promise<Wynik> {
  const im = await db().importCennika.findUnique({ where: { id: importId } });
  if (!im || im.status !== "PODGLAD") return { ok: false, blad: "Import nie czeka na zatwierdzenie." };
  const rap = im.raport as unknown as RaportImportu | null;
  if (!rap?.nowe.some((n) => n.klucz === klucz)) return { ok: false, blad: "Ta pozycja nie jest na liście nowych." };
  const p = await db().produkt.findUnique({ where: { slug: produktSlug.trim() }, select: { id: true, slug: true } });
  if (!p) return { ok: false, blad: "Nie znaleziono produktu o takim adresie (slug)." };
  await db().$transaction([
    db().powiazanieHurtowni.upsert({ where: { hurtowniaId_klucz: { hurtowniaId: im.hurtowniaId, klucz } }, update: { produktId: p.id, autor: kto(s) }, create: { hurtowniaId: im.hurtowniaId, klucz, produktId: p.id, autor: kto(s) } }),
    db().logAudytu.create({ data: { akcja: "cennikHurtowni.powiazanie", obiekt: "Hurtownia", obiektId: im.hurtowniaId, uzytkownikId: s.uid, zmiany: { kto: kto(s), klucz, produkt: p.slug } } }),
  ]);
  const r = await przeliczImport(importId);
  return r.ok ? { ok: true } : r;
}

export async function stawkaVat(): Promise<number | null> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_VAT } });
  return vatZKonfiguracji(k?.wartosc);
}

const dec = (v: { toNumber(): number } | null) => (v == null ? null : v.toNumber());

export const naWierszMarzy = (r: { zakres: WierszMarzy["zakres"]; kategoriaId: string | null; producentId: string | null; produktId: string | null; marzaProc: { toNumber(): number } | null; obowiazujeOd: Date; utworzono: Date }): WierszMarzy => ({
  zakres: r.zakres, kategoriaId: r.kategoriaId, producentId: r.producentId, produktId: r.produktId, marzaProc: dec(r.marzaProc), obowiazujeOd: r.obowiazujeOd, utworzono: r.utworzono,
});

type ProduktZCenami = Prisma.ProduktGetPayload<{ include: { kategoria: { select: { rodzicId: true } }; ceny: { include: { hurtownia: { select: { aktywna: true } } } } } }>;
const ZAKRES_CEN = { kategoria: { select: { rodzicId: true } }, ceny: { include: { hurtownia: { select: { aktywna: true } } } } } as const;

function policz(p: ProduktZCenami, reguly: WierszMarzy[], vat: number | null): CenaSprzedazy {
  return cenaSprzedazy({
    ceny: p.ceny.map((c) => ({
      zakupNetto: dec(c.zakupNetto), sprzedazBrutto: dec(c.sprzedazBrutto), zrodlo: c.zrodlo, hurtowniaId: c.hurtowniaId, obowiazujeOd: c.obowiazujeOd,
      utworzono: c.utworzono, hurtowniaAktywna: c.hurtownia ? c.hurtownia.aktywna : undefined, demo: c.demo,
    })),
    reguly,
    produkt: { id: p.id, kategoriaId: p.kategoriaId, kategoriaRodzicId: p.kategoria.rodzicId, producentId: p.producentId },
    vatProc: vat,
  });
}

/** Cena sprzedaży produktu według sekcji 6 (hurtownia + marża + VAT → cena z panelu → wycena po kontakcie). */
export async function cenaProduktu(produktId: string): Promise<CenaSprzedazy | null> {
  const p = await db().produkt.findUnique({ where: { id: produktId }, include: ZAKRES_CEN });
  if (!p) return null;
  const [reguly, vat] = await Promise.all([
    db().regulaMarzy.findMany({ where: { OR: [{ zakres: "GLOBALNA" }, { produktId: p.id }, { producentId: p.producentId }, { kategoriaId: { in: [p.kategoriaId, p.kategoria.rodzicId].filter((x): x is string => !!x) } }] } }),
    stawkaVat(),
  ]);
  return policz(p, reguly.map(naWierszMarzy), vat);
}

/** Cena produktu z bazy po slugu (z oznaczeniem demo produktu). Produktu nie ma w bazie → brak wpisu w mapie. */
export interface CenaPoSlugu { produktId: string; cena: CenaSprzedazy; vatProc: number | null; demo: boolean }

/** Ceny wielu produktów naraz (strona publiczna, zamówienia): jedno zapytanie o produkty, jedno o reguły marży. */
export async function cenyProduktowPoSlugach(slugi: string[]): Promise<Map<string, CenaPoSlugu>> {
  const unikalne = [...new Set(slugi.filter(Boolean))];
  if (!unikalne.length) return new Map();
  const [produkty, reguly, vat] = await Promise.all([
    db().produkt.findMany({ where: { slug: { in: unikalne } }, include: ZAKRES_CEN }),
    db().regulaMarzy.findMany(),
    stawkaVat(),
  ]);
  const wiersze = reguly.map(naWierszMarzy);
  return new Map(produkty.map((p) => {
    const cena = policz(p, wiersze, vat);
    return [p.slug, { produktId: p.id, cena, vatProc: vat, demo: p.demo || cena.demo }];
  }));
}
