import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { rozwiazAdresWebhooka } from "@/lib/leady/bezpiecznyUrl";
import { ofertyPokazowe, DOMENA_DEMO } from "./demo";
import { czytajFeed, linkPartnerski, type WynikFeedu } from "./feed";
import { dopasujPozycje, zbudujIndeks } from "./dopasowanie";
import { punktDnia, podsumujHistorie, type PodsumowanieHistorii } from "./historia";
import { ofertyDoPokazania, podsumuj, type Miejsce, type OfertaPubliczna, type PodsumowanieOfert } from "./oferty";

const dec = (v: { toNumber(): number } | null) => (v == null ? null : v.toNumber());
const trybDemo = () => process.env.DEMO_MODE === "true";

export const LIMIT_FEEDU = 20 * 1024 * 1024;

/**
 * Oferty sklepów dla podanych produktów (slug → oferty, jeszcze nieprzefiltrowane).
 * Z bazy: tylko aktywne oferty aktywnych źródeł; oferty demo tylko przy DEMO_MODE=true.
 * Bez bazy (podgląd fazy A): oferty pokazowe wyliczone w kodzie.
 */
export const ofertyProduktow = cache(async (slugi: readonly string[]): Promise<Record<string, OfertaPubliczna[]>> => {
  const wynik: Record<string, OfertaPubliczna[]> = Object.fromEntries(slugi.map((s) => [s, []]));
  if (!slugi.length) return wynik;
  if (!bazaDostepna()) {
    const katalog = await pobierzKatalog();
    for (const s of slugi) {
      const p = katalog.produkt(s);
      if (p) wynik[s] = ofertyPokazowe(p).map(({ url: _url, ...o }) => o);
    }
    return wynik;
  }
  const demo = trybDemo();
  const rekordy = await db().ofertaSklepu.findMany({
    where: { aktywna: true, produkt: { slug: { in: [...slugi] } }, zrodlo: { aktywne: true, ...(demo ? {} : { demo: false }) }, ...(demo ? {} : { demo: false }) },
    include: { zrodlo: { select: { sklep: true, waznoscGodzin: true } }, produkt: { select: { slug: true } } },
  });
  for (const r of rekordy) {
    (wynik[r.produkt.slug] ??= []).push({
      id: r.id, sklep: r.zrodlo.sklep, cenaBrutto: r.cenaBrutto.toNumber(), kosztDostawy: dec(r.kosztDostawy), dostawaOpis: r.dostawaOpis,
      dostepnosc: r.dostepnosc, aktualizacja: r.aktualizacja, waznoscGodzin: r.zrodlo.waznoscGodzin, demo: r.demo,
    });
  }
  return wynik;
});

/** Oferty jednego produktu gotowe do pokazania (aktualne, od najtańszej). */
export async function ofertyDoKarty(slug: string): Promise<OfertaPubliczna[]> {
  return ofertyDoPokazania((await ofertyProduktow([slug]))[slug] ?? []);
}

/** „od X zł w N sklepach” dla wielu produktów (listy, porównywarka, wynik doboru). */
export async function podsumowaniaOfert(slugi: string[]): Promise<Record<string, PodsumowanieOfert | null>> {
  const o = await ofertyProduktow([...new Set(slugi)].sort());
  return Object.fromEntries(slugi.map((s) => [s, podsumuj(o[s] ?? [])]));
}

// ───────── przekierowanie /idz/[id] ─────────

export type CelPrzejscia = { rodzaj: "sklep"; url: string } | { rodzaj: "demo"; sklep: string; slug: string } | { rodzaj: "brak"; slug: string | null };

/**
 * Dokąd przekierować i (opcjonalnie) zapisać kliknięcie. Przekierowujemy wyłącznie na adres oferty zapisany w bazie
 * (bez otwartego przekierowania). Oferta nieaktualna / wyłączona → karta produktu. Kliknięcie bez danych osobowych.
 */
export async function przejdzDoOferty(id: string, miejsce: Miejsce | null, liczyc: boolean): Promise<CelPrzejscia> {
  if (!bazaDostepna()) {
    const m = /^demo-(\d)-(.+)$/.exec(id);
    if (!m) return { rodzaj: "brak", slug: null };
    const p = (await pobierzKatalog()).produkt(m[2]);
    const o = p ? ofertyPokazowe(p)[Number(m[1])] : undefined;
    return o && p ? { rodzaj: "demo", sklep: o.sklep, slug: p.slug } : { rodzaj: "brak", slug: p?.slug ?? null };
  }
  const o = await db().ofertaSklepu.findUnique({ where: { id }, include: { zrodlo: true, produkt: { select: { slug: true } } } });
  if (!o) return { rodzaj: "brak", slug: null };
  const pokazywana = o.aktywna && o.zrodlo.aktywne && (trybDemo() || !o.demo);
  const [aktualna] = ofertyDoPokazania([{ id: o.id, sklep: o.zrodlo.sklep, cenaBrutto: o.cenaBrutto.toNumber(), kosztDostawy: null, dostawaOpis: null, dostepnosc: o.dostepnosc, aktualizacja: o.aktualizacja, waznoscGodzin: o.zrodlo.waznoscGodzin, demo: o.demo }]);
  if (!pokazywana || !aktualna) return { rodzaj: "brak", slug: o.produkt.slug };
  const demo = o.demo || new URL(o.url).hostname.endsWith(DOMENA_DEMO);
  // Najpierw sprawdzamy, czy szablon da poprawny adres (bez zapisu kliknięcia w ślepą uliczkę).
  if (!demo && !linkPartnerski(o.url, o.zrodlo.szablonLinku)) return { rodzaj: "brak", slug: o.produkt.slug };
  // Zapis kliknięcia PRZED zbudowaniem linku: jego id trafia do szablonu jako {klik} (subID sieci/sklepu).
  let klik: string | null = null;
  if (liczyc) {
    klik = await db().klikniecieOferty.create({ data: { ofertaId: o.id, zrodloId: o.zrodloId, produktId: o.produktId, miejsce, cenaBrutto: o.cenaBrutto, demo: o.demo }, select: { id: true } })
      .then((k) => k.id).catch(() => null);
  }
  if (demo) return { rodzaj: "demo", sklep: o.zrodlo.sklep, slug: o.produkt.slug };
  return { rodzaj: "sklep", url: linkPartnerski(o.url, o.zrodlo.szablonLinku, klik)! };
}

// ───────── historia ceny ─────────

/** Zapis najniższej aktualnej ceny dnia (wszystkie aktywne źródła) dla podanych produktów. Produkty bez ofert – bez zapisu. */
export async function zapiszHistorieCen(produktIds: string[], teraz: Date = new Date()): Promise<number> {
  if (!produktIds.length) return 0;
  const rekordy = await db().ofertaSklepu.findMany({
    where: { aktywna: true, produktId: { in: produktIds }, zrodlo: { aktywne: true } },
    include: { zrodlo: { select: { sklep: true, waznoscGodzin: true } } },
  });
  let n = 0;
  for (const id of produktIds) {
    const pkt = punktDnia(rekordy.filter((r) => r.produktId === id).map((r) => ({
      id: r.id, sklep: r.zrodlo.sklep, cenaBrutto: r.cenaBrutto.toNumber(), kosztDostawy: null, dostawaOpis: null,
      dostepnosc: r.dostepnosc, aktualizacja: r.aktualizacja, waznoscGodzin: r.zrodlo.waznoscGodzin, demo: r.demo,
    })), teraz);
    if (!pkt) continue;
    const dane = { najnizsza: pkt.najnizsza, liczbaSklepow: pkt.liczbaSklepow, demo: pkt.demo, aktualizacja: teraz };
    await db().cenaOfertDzienna.upsert({ where: { produktId_dzien: { produktId: id, dzien: pkt.dzien } }, create: { produktId: id, dzien: pkt.dzien, ...dane }, update: dane });
    n++;
  }
  return n;
}

/** Historia najniższej ceny w sklepach (okno w dniach). Zapisy demo tylko przy DEMO_MODE=true. Bez bazy – null. */
export async function historiaCeny(slug: string, dni = 90, teraz: Date = new Date()): Promise<PodsumowanieHistorii | null> {
  if (!bazaDostepna()) return null;
  const p = await db().produkt.findUnique({ where: { slug }, select: { id: true } });
  if (!p) return null;
  const wiersze = await db().cenaOfertDzienna.findMany({
    where: { produktId: p.id, dzien: { gte: new Date(teraz.getTime() - (dni + 1) * 86400_000) }, ...(trybDemo() ? {} : { demo: false }) },
    orderBy: { dzien: "asc" },
  });
  return podsumujHistorie(wiersze.map((w) => ({ dzien: w.dzien, najnizsza: w.najnizsza.toNumber(), liczbaSklepow: w.liczbaSklepow, demo: w.demo })), dni, teraz);
}

// ───────── import feedu ─────────

export interface WynikImportuOfert { ok: true; id: string; wierszy: number; dopasowane: number; doKolejki: number; wylaczone: number; bledy: number }

/**
 * Zapis wczytanego feedu jednego sklepu:
 * dopasowane pozycje → oferty (nowe albo zaktualizowane, aktualizacja = teraz),
 * niedopasowane → kolejka ręcznego dopasowania (decyzje „pomiń” i „powiąż” są pamiętane),
 * oferty tego sklepu, których nie ma w pliku → wyłączone (znikają ze strony).
 */
export async function zapiszFeed(zrodloId: string, feed: WynikFeedu, plikNazwa: string, autor: string, teraz: Date = new Date()): Promise<WynikImportuOfert> {
  const zrodlo = await db().zrodloOfert.findUniqueOrThrow({ where: { id: zrodloId } });
  const [produkty, decyzje, istniejace] = await Promise.all([
    db().produkt.findMany({ where: { status: { not: "ODRZUCONE" }, jestOsprzetem: false }, select: { id: true, ean: true, kodProducenta: true } }),
    db().dopasowanieOferty.findMany({ where: { zrodloId }, select: { klucz: true, status: true, produktId: true } }),
    db().ofertaSklepu.findMany({ where: { zrodloId }, select: { id: true, klucz: true } }),
  ]);
  const reczne = decyzje.filter((d) => d.status === "POWIAZANE" && d.produktId).map((d) => ({ klucz: d.klucz, produktId: d.produktId! }));
  const ind = zbudujIndeks(produkty, reczne);
  const pominiete = new Set(decyzje.filter((d) => d.status === "POMINIETE").map((d) => d.klucz));
  const znaneDecyzje = new Set(decyzje.map((d) => d.klucz));
  const istniejaceKlucze = new Map(istniejace.map((o) => [o.klucz, o.id]));

  const dopasowane: { p: WynikFeedu["pozycje"][number]; produktId: string }[] = [];
  const doKolejki: WynikFeedu["pozycje"] = [];
  for (const p of feed.pozycje) {
    const d = dopasujPozycje(p, ind);
    if (d.produktId) dopasowane.push({ p, produktId: d.produktId });
    else if (!pominiete.has(p.klucz)) doKolejki.push(p);
  }
  const kluczeWPliku = new Set(dopasowane.map((d) => d.p.klucz));
  const doWylaczenia = istniejace.filter((o) => !kluczeWPliku.has(o.klucz)).map((o) => o.id);

  const imp = await db().$transaction(async (tx) => {
    const nowe = dopasowane.filter((d) => !istniejaceKlucze.has(d.p.klucz));
    const dane = (d: (typeof dopasowane)[number]) => ({
      produktId: d.produktId, url: d.p.url, cenaBrutto: d.p.cenaBrutto, kosztDostawy: d.p.kosztDostawy, dostawaOpis: d.p.dostawaOpis,
      dostepnosc: d.p.dostepnosc, aktualizacja: teraz, aktywna: true, demo: zrodlo.demo,
    });
    if (nowe.length) await tx.ofertaSklepu.createMany({ data: nowe.map((d) => ({ zrodloId, klucz: d.p.klucz, ...dane(d) })) });
    for (const d of dopasowane.filter((d) => istniejaceKlucze.has(d.p.klucz))) await tx.ofertaSklepu.update({ where: { id: istniejaceKlucze.get(d.p.klucz)! }, data: dane(d) });
    if (doWylaczenia.length) await tx.ofertaSklepu.updateMany({ where: { id: { in: doWylaczenia } }, data: { aktywna: false } });
    const kolejkaNowe = doKolejki.filter((p) => !znaneDecyzje.has(p.klucz));
    if (kolejkaNowe.length) {
      await tx.dopasowanieOferty.createMany({
        data: kolejkaNowe.map((p) => ({ zrodloId, klucz: p.klucz, ean: p.ean, kodProducenta: p.kodProducenta, nazwa: p.nazwa, cenaBrutto: p.cenaBrutto, url: p.url, ostatnio: teraz })),
        skipDuplicates: true,
      });
    }
    const kolejkaZnane = doKolejki.filter((p) => znaneDecyzje.has(p.klucz)).map((p) => p.klucz);
    if (kolejkaZnane.length) await tx.dopasowanieOferty.updateMany({ where: { zrodloId, klucz: { in: kolejkaZnane } }, data: { ostatnio: teraz } });
    const r = await tx.importOfert.create({
      data: {
        zrodloId, plikNazwa: plikNazwa.slice(0, 200), wierszy: feed.pozycje.length + feed.bledy.filter((b) => b.l > 0).length, dopasowane: dopasowane.length,
        doKolejki: doKolejki.length, wylaczone: doWylaczenia.length, bledy: feed.bledy.length,
        raport: { format: feed.format, bledy: feed.bledy.slice(0, 50) } as unknown as Prisma.InputJsonValue, utworzyl: autor,
      },
    });
    await tx.zrodloOfert.update({ where: { id: zrodloId }, data: { ostatniImport: teraz } });
    await tx.logAudytu.create({ data: { akcja: "oferty.import", obiekt: "ZrodloOfert", obiektId: zrodloId, zmiany: { kto: autor, plik: plikNazwa, dopasowane: dopasowane.length, doKolejki: doKolejki.length, wylaczone: doWylaczenia.length } } });
    return r;
  }, { timeout: 120_000 });
  await zapiszHistorieCen([...new Set(dopasowane.map((d) => d.produktId))], teraz).catch(() => {});
  return { ok: true, id: imp.id, wierszy: imp.wierszy, dopasowane: imp.dopasowane, doKolejki: imp.doKolejki, wylaczone: imp.wylaczone, bledy: imp.bledy };
}

export async function importujPlik(zrodloId: string, bajty: Uint8Array, plikNazwa: string, autor: string): Promise<WynikImportuOfert | { ok: false; blad: string }> {
  const z = await db().zrodloOfert.findUnique({ where: { id: zrodloId } });
  if (!z) return { ok: false, blad: "Nie znaleziono źródła ofert." };
  if (z.rodzaj === "CENEO_API" || z.rodzaj === "RECZNE") return { ok: false, blad: "To źródło nie przyjmuje plików feedu." };
  const feed = czytajFeed(bajty);
  if (!feed.pozycje.length) return { ok: false, blad: feed.bledy[0]?.powod ? `Nie wczytano żadnej pozycji. ${feed.bledy[0].powod}` : "Nie wczytano żadnej pozycji – sprawdź format pliku." };
  return zapiszFeed(zrodloId, feed, plikNazwa, autor);
}

/** Pobranie feedu z adresu źródła (https, adres publiczny, limit rozmiaru i czasu). */
export async function pobierzFeedZAdresu(zrodloId: string, autor: string, pobierz: typeof fetch = fetch): Promise<WynikImportuOfert | { ok: false; blad: string }> {
  const z = await db().zrodloOfert.findUnique({ where: { id: zrodloId } });
  if (!z?.adresFeedu) return { ok: false, blad: "Źródło nie ma adresu feedu." };
  const adres = await rozwiazAdresWebhooka(z.adresFeedu);
  if (!adres.ok) return { ok: false, blad: adres.blad };
  try {
    const r = await pobierz(z.adresFeedu, { redirect: "error", signal: AbortSignal.timeout(60_000), headers: { "user-agent": "Piecomat-feed/1.0" } });
    if (!r.ok || !r.body) return { ok: false, blad: `Serwer sklepu odpowiedział kodem ${r.status}.` };
    const czesci: Uint8Array[] = [];
    let razem = 0;
    for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) {
      razem += c.length;
      if (razem > LIMIT_FEEDU) return { ok: false, blad: `Feed większy niż ${LIMIT_FEEDU / 1024 / 1024} MB.` };
      czesci.push(c);
    }
    const bajty = new Uint8Array(razem);
    let o = 0;
    for (const c of czesci) { bajty.set(c, o); o += c.length; }
    return importujPlik(zrodloId, bajty, z.adresFeedu, autor);
  } catch {
    return { ok: false, blad: "Nie udało się pobrać feedu (przekroczony czas, przekierowanie albo błąd połączenia)." };
  }
}

/** Cron: feedy z adresem, aktywne, nie-demo. Zwraca liczbę udanych i błędnych pobrań. */
export async function odswiezFeedy(): Promise<{ ok: number; bledy: number }> {
  const zrodla = await db().zrodloOfert.findMany({ where: { aktywne: true, demo: false, adresFeedu: { not: null }, rodzaj: { in: ["FEED_XML", "FEED_CSV"] } }, select: { id: true } });
  let ok = 0, bledy = 0;
  for (const z of zrodla) {
    const w = await pobierzFeedZAdresu(z.id, "cron").catch(() => ({ ok: false as const, blad: "wyjątek" }));
    if (w.ok) ok++; else bledy++;
  }
  return { ok, bledy };
}

// ───────── statystyki do panelu ─────────

export interface StatystykaSklepu { zrodloId: string; sklep: string; demo: boolean; dni7: number; dni30: number; razem: number; oferty: number; kolejka: number; ostatniImport: Date | null; aktywne: boolean; rodzaj: string }

export async function statystykiSklepow(teraz: Date = new Date()): Promise<StatystykaSklepu[]> {
  const d7 = new Date(teraz.getTime() - 7 * 86400_000), d30 = new Date(teraz.getTime() - 30 * 86400_000);
  const [zrodla, k7, k30, kAll, oferty, kolejka] = await Promise.all([
    db().zrodloOfert.findMany({ orderBy: { sklep: "asc" } }),
    db().klikniecieOferty.groupBy({ by: ["zrodloId"], where: { utworzono: { gte: d7 } }, _count: { _all: true } }),
    db().klikniecieOferty.groupBy({ by: ["zrodloId"], where: { utworzono: { gte: d30 } }, _count: { _all: true } }),
    db().klikniecieOferty.groupBy({ by: ["zrodloId"], _count: { _all: true } }),
    db().ofertaSklepu.groupBy({ by: ["zrodloId"], where: { aktywna: true }, _count: { _all: true } }),
    db().dopasowanieOferty.groupBy({ by: ["zrodloId"], where: { status: "OCZEKUJE" }, _count: { _all: true } }),
  ]);
  const m = (g: { zrodloId: string; _count: { _all: number } }[]) => new Map(g.map((x) => [x.zrodloId, x._count._all]));
  const [m7, m30, mAll, mOf, mKol] = [m(k7), m(k30), m(kAll), m(oferty), m(kolejka)];
  return zrodla.map((z) => ({
    zrodloId: z.id, sklep: z.sklep, demo: z.demo, dni7: m7.get(z.id) ?? 0, dni30: m30.get(z.id) ?? 0, razem: mAll.get(z.id) ?? 0,
    oferty: mOf.get(z.id) ?? 0, kolejka: mKol.get(z.id) ?? 0, ostatniImport: z.ostatniImport, aktywne: z.aktywne, rodzaj: z.rodzaj,
  }));
}

/** Najczęściej klikane produkty (30 dni). */
export async function najczesciejKlikane(teraz: Date = new Date(), ile = 10) {
  const g = await db().klikniecieOferty.groupBy({ by: ["produktId"], where: { utworzono: { gte: new Date(teraz.getTime() - 30 * 86400_000) } }, _count: { _all: true }, orderBy: { _count: { produktId: "desc" } }, take: ile });
  const p = await db().produkt.findMany({ where: { id: { in: g.map((x) => x.produktId) } }, select: { id: true, model: true, slug: true, producent: { select: { nazwa: true } } } });
  return g.map((x) => { const pr = p.find((y) => y.id === x.produktId); return { slug: pr?.slug ?? "", nazwa: pr ? `${pr.producent.nazwa} ${pr.model}` : "(usunięty produkt)", klikniecia: x._count._all }; });
}

/** Kliknięcia wg miejsca na stronie (30 dni) – czy klienci klikają z karty, listy czy wyniku doboru. */
export async function klikniecieWgMiejsca(teraz: Date = new Date()) {
  const g = await db().klikniecieOferty.groupBy({ by: ["miejsce"], where: { utworzono: { gte: new Date(teraz.getTime() - 30 * 86400_000) } }, _count: { _all: true } });
  return g.map((x) => ({ miejsce: x.miejsce ?? "nieznane", klikniecia: x._count._all }));
}
