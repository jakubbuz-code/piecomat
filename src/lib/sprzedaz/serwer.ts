import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Sesja } from "@/lib/sesja";
import { trybDemo } from "@/lib/portfel/tryb";
import { zlote } from "@/lib/portfel/ustawienia";
import { cenyProduktowPoSlugach } from "@/lib/hurtownie/serwer";
import { utworzZamowienie, zmienStatusZamowienia } from "@/lib/hurtownie/zamowieniaSerwer";
import { schematPozycjiBom, sumaNetto, type AdresDostawy } from "@/lib/hurtownie/zamowienia";
import { wyslijEmail } from "@/lib/email/serwer";
import { platnoscPrzyjeta, potwierdzenieOdstapienia, zmianaStatusuZamowienia } from "@/lib/email/szablony";
import { linkStrefy } from "@/lib/strefa/link";
import { kanalZdarzenCrmMock } from "@/lib/leady/kanaly";
import { dataGodzina } from "@/lib/format";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { nazwaSrodowiska, wyslijAlert } from "@/lib/system/serwer";
import { BladSprzedazy, OPCJE_TX, anulujPlatnoscKlienta, saldoZamowienia, zaksiegujWplate, zaksiegujZwrot } from "./ksiega";
import { dostarczZdarzeniaCrm, zapiszZdarzenieCrm } from "./crm";
import { operatorPlatnosciKlienta, type ZdarzenieOperatora } from "./operator";
import { raportMarzy } from "./marza";
import {
  ETYKIETY_ZAMOWIENIA_KLIENTA, bladPlatnosci, mozeOdstapic, numerZamowieniaKlienta, opcjePlatnosci, pozycjeSprzedazy, sprawdzZmianeStatusu,
  sumaBruttoGrosze, terminOdstapienia, wpisHistorii, type CenaPozycji, type DaneDostawy, type NowaPozycjaKlienta, type PozycjaBomSprzedazy,
  type RodzajPlatnosci, type StatusZamowieniaKlienta, type Wynik,
} from "./reguly";
import { KLUCZ_SPRZEDAZY, regulaminDomyslny, scalSprzedaz, type UstawieniaSprzedazy, type WersjaRegulaminu } from "./ustawienia";
import { zmienStatusKlientaTx } from "./zmiany";

/**
 * Sprzedaż zestawów (etap 15): przygotowanie zamówienia klienta, płatność przez operatora (atrapa w trybie testowym),
 * powiadomienia operatora, statusy, odstąpienie, zwroty, zamówienie do hurtowni, raport marży.
 */

// ───────── Ustawienia i regulamin ─────────

export async function ustawieniaSprzedazy(): Promise<UstawieniaSprzedazy> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_SPRZEDAZY } });
  return scalSprzedaz(k?.wartosc);
}

export async function zapiszUstawieniaSprzedazy(u: UstawieniaSprzedazy, s: Sesja) {
  const przed = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_SPRZEDAZY } });
  const wartosc = { zaliczkaGrosze: u.zaliczkaGrosze } as Prisma.InputJsonValue;
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz: KLUCZ_SPRZEDAZY }, update: { wartosc, zatwierdzil: s.email }, create: { klucz: KLUCZ_SPRZEDAZY, wartosc, zatwierdzil: s.email } }),
    db().logAudytu.create({ data: { akcja: "sprzedaz.ustawienia", obiekt: "Konfiguracja", obiektId: KLUCZ_SPRZEDAZY, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: (przed?.wartosc ?? null) as Prisma.InputJsonValue, po: wartosc } } }),
  ]);
}

export async function regulaminAktualny(): Promise<WersjaRegulaminu> {
  const r = await db().regulaminSprzedazy.findFirst({ orderBy: { wersja: "desc" } });
  return r ? { wersja: r.wersja, tresc: r.tresc, szkic: r.szkic, utworzono: r.utworzono } : regulaminDomyslny;
}

/** Nowa wersja regulaminu (historia zostaje). Blokada doradcza – dwie równoległe zmiany nie dostaną tego samego numeru. */
export async function dodajWersjeRegulaminu(tresc: string, szkic: boolean, s: Sesja): Promise<Wynik<{ wersja: number }>> {
  const t = tresc.trim();
  if (t.length < 50) return { ok: false, blad: "Treść regulaminu jest za krótka." };
  if (t.length > 100_000) return { ok: false, blad: "Treść regulaminu jest za długa." };
  const wersja = await db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('regulamin_sprzedazy'))`;
    const ost = await tx.regulaminSprzedazy.findFirst({ orderBy: { wersja: "desc" }, select: { wersja: true } });
    const r = await tx.regulaminSprzedazy.create({ data: { wersja: (ost?.wersja ?? 0) + 1, tresc: t, szkic, utworzyl: s.email } });
    await tx.logAudytu.create({ data: { akcja: "sprzedaz.regulamin", obiekt: "RegulaminSprzedazy", obiektId: r.id, uzytkownikId: s.uid, zmiany: { kto: s.email, wersja: r.wersja, szkic } } });
    return r.wersja;
  });
  return { ok: true, wersja };
}

/** Działania po zatwierdzeniu transakcji (e-mail do klienta): błąd nie cofa ani nie psuje zapisanej operacji. */
async function poZapisie(f: () => Promise<unknown>) {
  try { await f(); } catch (e) { console.error("Sprzedaż: powiadomienie po zapisie nie powiodło się.", (e as Error).message); }
}

// ───────── Ceny pozycji ─────────

function bomZapytania(bom: unknown): PozycjaBomSprzedazy[] {
  if (!Array.isArray(bom)) return [];
  return bom.flatMap((b) => {
    const r = schematPozycjiBom.safeParse(b);
    if (!r.success) return [];
    const cena = (b as { cena?: unknown }).cena;
    return [{ ...r.data, cena: typeof cena === "number" ? cena : null, demo: r.data.demo ?? false }];
  });
}

/** Wycena pozycji zestawu z cennika Piecomatu (sekcja 6). */
export async function wycenZestaw(bom: unknown): Promise<{ pozycje: NowaPozycjaKlienta[]; braki: string[]; kwotaBruttoGrosze: number | null }> {
  const b = bomZapytania(bom);
  const ceny = await cenyProduktowPoSlugach(b.flatMap((x) => (x.slug ? [x.slug] : [])));
  const mapa = new Map<string, { produktId: string; cena: CenaPozycji }>();
  for (const [slug, c] of ceny) {
    const cs = c.cena;
    mapa.set(slug, {
      produktId: c.produktId,
      cena: cs.brutto != null
        ? { brutto: cs.brutto, netto: cs.netto, zakupNetto: cs.zakupNetto, vatProc: c.vatProc, zrodlo: cs.zrodlo, demo: c.demo }
        : { brutto: null, netto: null, zakupNetto: cs.zakupNetto, vatProc: c.vatProc, zrodlo: cs.zrodlo, demo: c.demo },
    });
  }
  const { pozycje, braki } = pozycjeSprzedazy(b, mapa, trybDemo());
  const kwota = braki.length || !pozycje.length ? null : sumaBruttoGrosze(pozycje.map((p) => ({ ilosc: p.ilosc, cenaBrutto: p.cenaBrutto })));
  return { pozycje, braki: pozycje.length ? braki : ["Zestaw nie zawiera towaru do sprzedaży."], kwotaBruttoGrosze: kwota };
}

// ───────── Stan dla strefy klienta (ekran 10) ─────────

export async function stanSprzedazy(zapytanieId: string) {
  const z = await db().zapytanie.findUnique({
    where: { id: zapytanieId },
    select: {
      id: true, numer: true, bom: true, demo: true, konfiguracjaStatus: true, konfiguracjaUwagi: true, imie: true, kodPocztowy: true, telefon: true,
      zamowienieKlienta: { include: { pozycje: { orderBy: { id: "asc" } }, platnosci: { orderBy: { utworzono: "desc" } }, wpisy: { orderBy: { utworzono: "asc" } } } },
    },
  });
  if (!z) return null;
  const [u, regulamin] = await Promise.all([ustawieniaSprzedazy(), regulaminAktualny()]);
  const operator = operatorPlatnosciKlienta();
  const zam = z.zamowienieKlienta;
  const saldo = zam ? zam.wpisy.reduce((s, w) => s + w.kwotaGrosze, 0) : 0;
  // Nowe (albo ponownie przygotowywane) zamówienie: wycena z aktualnego cennika; po wpłacie – kwoty z zamówienia.
  const doPrzygotowania = !zam || ((zam.status === "OCZEKUJE_NA_PLATNOSC" || zam.status === "ANULOWANE") && saldo === 0);
  const wycena = doPrzygotowania ? await wycenZestaw(z.bom) : null;
  const kwotaBrutto = wycena ? wycena.kwotaBruttoGrosze : zam!.kwotaBruttoGrosze;
  const status: StatusZamowieniaKlienta = zam && !doPrzygotowania ? zam.status : "OCZEKUJE_NA_PLATNOSC";
  const blad = bladPlatnosci({ konfiguracjaStatus: z.konfiguracjaStatus, operatorDostepny: !!operator, kwotaBruttoGrosze: kwotaBrutto });
  const opcje = blad || kwotaBrutto == null ? [] : opcjePlatnosci({ status, kwotaBruttoGrosze: kwotaBrutto, saldoGrosze: saldo, zaliczkaGrosze: u.zaliczkaGrosze });
  return {
    z, zam, saldo, wycena, doPrzygotowania, kwotaBrutto, blad, opcje, regulamin, operator, ustawienia: u,
    termin: zam ? terminOdstapienia(zam.dostarczono) : null,
    odstapienie: zam ? mozeOdstapic({ konsument: zam.konsument, status: zam.status, dostarczono: zam.dostarczono }) : null,
  };
}

// ───────── Rozpoczęcie płatności ─────────

/**
 * Klient wybiera zaliczkę / całość / dopłatę. Twarda blokada: bez zatwierdzonej konfiguracji nie powstaje ani
 * zamówienie, ani płatność. Nowe zamówienie wymaga danych dostawy i akceptacji regulaminu (wersja zapisywana).
 */
export async function rozpocznijPlatnosc(zapytanieId: string, o: { rodzaj: RodzajPlatnosci; dostawa: DaneDostawy | null; ip: string | null; adresPowrotu: string }): Promise<Wynik<{ adres: string }>> {
  const operator = operatorPlatnosciKlienta();
  const z = await db().zapytanie.findUnique({ where: { id: zapytanieId }, select: { id: true, numer: true, bom: true, demo: true, email: true, konfiguracjaStatus: true, zanonimizowano: true } });
  if (!z || z.zanonimizowano) return { ok: false, blad: "Nie znaleziono zapytania." };
  const wstepny = bladPlatnosci({ konfiguracjaStatus: z.konfiguracjaStatus, operatorDostepny: !!operator, kwotaBruttoGrosze: 0 });
  if (wstepny) return { ok: false, blad: wstepny };
  const [u, regulamin, wycena] = await Promise.all([ustawieniaSprzedazy(), regulaminAktualny(), wycenZestaw(z.bom)]);
  try {
    const platnosc = await db().$transaction(async (tx) => {
      // Jedno zamówienie na zapytanie: blokada na zapytanie serializuje podwójne kliknięcia.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sprzedaz:${zapytanieId}`}))`;
      // Ponowne sprawdzenie zatwierdzenia w transakcji (instalator mógł właśnie zmienić konfigurację).
      const q = await tx.zapytanie.findUniqueOrThrow({ where: { id: zapytanieId }, select: { konfiguracjaStatus: true, bom: true } });
      if (bladPlatnosci({ konfiguracjaStatus: q.konfiguracjaStatus, operatorDostepny: true, kwotaBruttoGrosze: 0 })) throw new BladSprzedazy("BRAK_ZATWIERDZENIA", "Płatność możliwa dopiero po zatwierdzeniu konfiguracji przez instalatora.");
      if (JSON.stringify(q.bom) !== JSON.stringify(z.bom)) throw new BladSprzedazy("KONFLIKT", "Konfiguracja zmieniła się w międzyczasie – odśwież stronę.");
      let zam = await tx.zamowienieKlienta.findUnique({ where: { zapytanieId } });
      if (zam) await tx.$queryRaw`SELECT id FROM "ZamowienieKlienta" WHERE id = ${zam.id} FOR UPDATE`;
      const saldo = zam ? await saldoZamowienia(tx, zam.id) : 0;
      const przygotuj = !zam || ((zam.status === "OCZEKUJE_NA_PLATNOSC" || zam.status === "ANULOWANE") && saldo === 0);
      if (przygotuj) {
        if (wycena.kwotaBruttoGrosze == null) throw new BladSprzedazy("ZLA_KWOTA", `Cena zestawu do weryfikacji – wycena po kontakcie (brak ceny: ${wycena.braki.join(", ")}).`);
        if (!o.dostawa) throw new BladSprzedazy("ZLA_KWOTA", "Podaj dane dostawy i zaakceptuj regulamin sprzedaży.");
        const d = o.dostawa;
        const dane = {
          status: "OCZEKUJE_NA_PLATNOSC" as const, kwotaBruttoGrosze: wycena.kwotaBruttoGrosze, konsument: d.konsument,
          odbiorca: d.odbiorca, ulica: d.ulica, kodPocztowy: d.kodPocztowy, miejscowosc: d.miejscowosc, telefon: d.telefon, email: z.email,
          regulaminWersja: regulamin.wersja, regulaminZaakceptowano: new Date(), ip: o.ip, dostarczono: null, odstapiono: null,
          demo: z.demo || trybDemo() || wycena.pozycje.some((p) => p.demo),
        };
        const pozycje = wycena.pozycje.map((p) => ({
          produktId: p.produktId, slug: p.slug, nazwa: p.nazwa, ilosc: p.ilosc, jednostka: p.jednostka, cenaBrutto: p.cenaBrutto!,
          cenaNetto: p.cenaNetto, vatProc: p.vatProc, cenaZakupuNetto: p.cenaZakupuNetto, zrodloCeny: p.zrodloCeny,
        }));
        const h = wpisHistorii("OCZEKUJE_NA_PLATNOSC", "klient", zam ? "zamówienie przygotowane ponownie" : "zamówienie złożone");
        if (!zam) {
          const [{ nextval }] = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('zamowienie_klienta_numer_seq')`;
          zam = await tx.zamowienieKlienta.create({ data: { ...dane, numer: numerZamowieniaKlienta(Number(dzienWarszawa().slice(0, 4)), nextval), zapytanieId, historia: [h] as unknown as Prisma.InputJsonValue, pozycje: { create: pozycje } } });
        } else {
          await tx.pozycjaZamowieniaKlienta.deleteMany({ where: { zamowienieId: zam.id } });
          zam = await tx.zamowienieKlienta.update({ where: { id: zam.id }, data: { ...dane, historia: [...(zam.historia as unknown[]), h] as Prisma.InputJsonValue, pozycje: { create: pozycje } } });
        }
        await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.zlozenie", obiekt: "ZamowienieKlienta", obiektId: zam.id, zmiany: { kto: "klient", zapytanie: z.numer, kwotaBruttoGrosze: dane.kwotaBruttoGrosze, regulaminWersja: regulamin.wersja, konsument: d.konsument } } });
        await zapiszZdarzenieCrm(tx, { rodzaj: "zamowienie.status", zamowienieId: zam.id, klucz: `zamowienie:${zam.id}:zlozenie:${(zam.historia as unknown[]).length}`, szczegoly: { po: "oczekuje_na_platnosc", kto: "klient" } });
      }
      const opcja = opcjePlatnosci({ status: zam!.status, kwotaBruttoGrosze: zam!.kwotaBruttoGrosze, saldoGrosze: saldo, zaliczkaGrosze: u.zaliczkaGrosze }).find((x) => x.rodzaj === o.rodzaj);
      if (!opcja) throw new BladSprzedazy("ZLA_KWOTA", "Ta forma płatności nie jest teraz dostępna.");
      // Jedna oczekująca płatność naraz – poprzednie (porzucone) anulujemy.
      await tx.platnoscKlienta.updateMany({ where: { zamowienieId: zam!.id, status: "OCZEKUJE" }, data: { status: "ANULOWANA" } });
      return tx.platnoscKlienta.create({ data: { zamowienieId: zam!.id, rodzaj: opcja.rodzaj, kwotaGrosze: opcja.kwotaGrosze, operator: operator!.nazwa, testowa: operator!.testowy } });
    }, OPCJE_TX);
    const r = await operator!.utworzPlatnosc({ platnoscId: platnosc.id, kwotaGrosze: platnosc.kwotaGrosze, opis: `Piecomat – zapytanie ${z.numer}`, adresPowrotu: o.adresPowrotu });
    if (r.zewnetrzneId) await db().platnoscKlienta.update({ where: { id: platnosc.id }, data: { zewnetrzneId: r.zewnetrzneId } });
    await dostarczCrm();
    return { ok: true, adres: r.adres };
  } catch (e) {
    if (e instanceof BladSprzedazy) return { ok: false, blad: e.message };
    throw e;
  }
}

// ───────── Powiadomienia operatora ─────────

export type WynikPowiadomienia =
  | { ok: true; nowy: boolean; doWyjasnienia?: boolean }
  | { ok: false; kod: "NIE_ZNALEZIONO" | "ODRZUCONE"; blad: string };

/**
 * Operator potwierdził wpłatę płatności już anulowanej (np. instalator zmienił konfigurację, gdy klient płacił).
 * Pieniądze są u operatora – nie odrzucamy powiadomienia (200), tylko zapisujemy wpłatę „do wyjaśnienia / do zwrotu”
 * poza księgą zamówienia i wysyłamy alert do nadzoru. Idempotentne (jedna wpłata do wyjaśnienia na płatność).
 */
async function zapiszWplateDoWyjasnienia(zd: ZdarzenieOperatora, kto: string, powod: string): Promise<boolean> {
  const p = await db().platnoscKlienta.findUnique({ where: { id: zd.platnoscId }, include: { zamowienie: { select: { id: true, numer: true, demo: true } } } });
  if (!p) return false;
  const nowy = await db().$transaction(async (tx) => {
    const byl = await tx.wplataDoWyjasnienia.findUnique({ where: { platnoscId: p.id } });
    if (byl) return false;
    const w = await tx.wplataDoWyjasnienia.create({
      data: { platnoscId: p.id, zamowienieId: p.zamowienieId, kwotaGrosze: zd.kwotaGrosze, zewnetrzneId: zd.zewnetrzneId ?? null, zdarzenieId: zd.id, powod, kto, demo: p.testowa || p.zamowienie.demo },
    });
    await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.wplata.doWyjasnienia", obiekt: "ZamowienieKlienta", obiektId: p.zamowienieId, zmiany: { kto, platnoscId: p.id, kwotaGrosze: zd.kwotaGrosze, zdarzenie: zd.id, wplataId: w.id, powod } } });
    return true;
  }, OPCJE_TX).catch((e) => {
    if ((e as { code?: string }).code === "P2002") return false;
    throw e;
  });
  if (nowy) {
    await poZapisie(() => wyslijAlert(
      `[Piecomat ${nazwaSrodowiska()}] Wpłata do wyjaśnienia / do zwrotu – zamówienie ${p.zamowienie.numer}`,
      `Operator potwierdził wpłatę ${zlote(zd.kwotaGrosze)} dla płatności, która była już anulowana (${powod}). Wpłata NIE została zaksięgowana na zamówieniu ${p.zamowienie.numer}. Sprawdź w panelu „Sprzedaż” i zdecyduj: zwrot klientowi albo wyjaśnienie.${p.testowa ? " (płatność testowa – atrapa operatora)" : ""}`,
    ));
  }
  return nowy;
}

/** Obsługa powiadomienia operatora (webhook albo atrapa). Idempotentna: powtórzenie nie dubluje wpłaty. */
export async function przyjmijPowiadomienie(zd: ZdarzenieOperatora, kto: string): Promise<WynikPowiadomienia> {
  try {
    if (zd.typ === "platnosc.anulowana") {
      const n = await db().$transaction((tx) => anulujPlatnoscKlienta(tx, zd.platnoscId), OPCJE_TX);
      return { ok: true, nowy: n };
    }
    const w = await db().$transaction(async (tx) => {
      const r = await zaksiegujWplate(tx, { platnoscId: zd.platnoscId, kwotaGrosze: zd.kwotaGrosze, kto, zewnetrzneId: zd.zewnetrzneId });
      if (r.nowy) {
        await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.wplata", obiekt: "ZamowienieKlienta", obiektId: r.zamowienieId, zmiany: { kto, platnoscId: zd.platnoscId, kwotaGrosze: zd.kwotaGrosze, zdarzenie: zd.id, saldoGrosze: r.saldoGrosze } } });
        await zapiszZdarzenieCrm(tx, { rodzaj: "zamowienie.platnosc", zamowienieId: r.zamowienieId, klucz: `platnosc:${zd.platnoscId}`, szczegoly: { kwotaGrosze: zd.kwotaGrosze, przed: r.przed.toLowerCase(), po: r.po.toLowerCase() } });
      }
      return r;
    }, OPCJE_TX);
    if (w.nowy) {
      await dostarczCrm();
      await poZapisie(async () => {
        const zam = await db().zamowienieKlienta.findUnique({ where: { id: w.zamowienieId }, select: { numer: true, email: true, zapytanieId: true, status: true } });
        const p = await db().platnoscKlienta.findUnique({ where: { id: zd.platnoscId }, select: { testowa: true } });
        if (!zam?.email) return;
        const t = platnoscPrzyjeta({ numer: zam.numer, kwota: zlote(zd.kwotaGrosze), status: ETYKIETY_ZAMOWIENIA_KLIENTA[zam.status], link: await linkStrefy(zam.zapytanieId), testowa: !!p?.testowa });
        await wyslijEmail({ ...t, do: zam.email, zapytanieId: zam.zapytanieId });
      });
    }
    return { ok: true, nowy: w.nowy };
  } catch (e) {
    if (e instanceof BladSprzedazy && e.kod === "ANULOWANA" && zd.typ === "platnosc.oplacona") {
      const nowy = await zapiszWplateDoWyjasnienia(zd, kto, e.message);
      return { ok: true, nowy, doWyjasnienia: true };
    }
    if (e instanceof BladSprzedazy) {
      await db().logAudytu.create({ data: { akcja: "zamowienieKlienta.wplata.odrzucona", obiekt: "PlatnoscKlienta", obiektId: zd.platnoscId, zmiany: { kto, kod: e.kod, blad: e.message, kwotaGrosze: zd.kwotaGrosze } } });
      return { ok: false, kod: e.kod === "NIE_ZNALEZIONO" ? "NIE_ZNALEZIONO" : "ODRZUCONE", blad: e.message };
    }
    throw e;
  }
}

/** Atrapa operatora: klient „płaci” na stronie testowej – tylko w trybie testowym i tylko płatność własnego zamówienia. */
export async function zaplacTestowo(zapytanieId: string, platnoscId: string): Promise<Wynik> {
  if (!operatorPlatnosciKlienta()?.testowy) return { ok: false, blad: "Płatności testowe są wyłączone." };
  const p = await db().platnoscKlienta.findUnique({ where: { id: platnoscId }, include: { zamowienie: { select: { zapytanieId: true } } } });
  if (!p || p.zamowienie.zapytanieId !== zapytanieId) return { ok: false, blad: "Nie znaleziono płatności." };
  const w = await przyjmijPowiadomienie({ id: `atrapa-${p.id}`, typ: "platnosc.oplacona", platnoscId: p.id, kwotaGrosze: p.kwotaGrosze, zewnetrzneId: p.zewnetrzneId }, "operator:atrapa");
  if (w.ok && w.doWyjasnienia) return { ok: false, blad: "Ta płatność została anulowana – wpłata trafiła do wyjaśnienia, Piecomat zwróci pieniądze. Odśwież stronę i rozpocznij płatność ponownie." };
  return w.ok ? { ok: true } : { ok: false, blad: w.blad };
}

export async function anulujPlatnoscZeStrefy(zapytanieId: string, platnoscId: string): Promise<Wynik> {
  const p = await db().platnoscKlienta.findUnique({ where: { id: platnoscId }, include: { zamowienie: { select: { zapytanieId: true } } } });
  if (!p || p.zamowienie.zapytanieId !== zapytanieId) return { ok: false, blad: "Nie znaleziono płatności." };
  const n = await db().$transaction((tx) => anulujPlatnoscKlienta(tx, platnoscId), OPCJE_TX);
  return n ? { ok: true } : { ok: false, blad: "Płatność nie oczekuje na opłacenie." };
}

// ───────── Odstąpienie (klient) ─────────

export async function odstapOdUmowy(zapytanieId: string, ip: string | null): Promise<Wynik> {
  const zam = await db().zamowienieKlienta.findUnique({ where: { zapytanieId } });
  if (!zam) return { ok: false, blad: "Brak zamówienia." };
  const teraz = new Date();
  const m = mozeOdstapic({ konsument: zam.konsument, status: zam.status, dostarczono: zam.dostarczono }, teraz);
  if (!m.ok) return m;
  const r = await db().$transaction(async (tx) => {
    // Warunki sprawdzane ponownie pod blokadą (termin i status w chwili zapisu).
    const w = await zmienStatusKlientaTx(tx, { zamowienieId: zam.id, z: ["ZALICZKA_OPLACONA", "OPLACONE", "ZAMOWIONE", "WYSLANE", "DOSTARCZONE"], na: "ODSTAPIENIE", kto: "klient", uwaga: "oświadczenie o odstąpieniu złożone w strefie klienta", dane: { odstapiono: teraz }, teraz });
    if (w.zmieniono) {
      const t = terminOdstapienia(zam.dostarczono);
      if (t && teraz > t) throw new BladSprzedazy("KONFLIKT", "Termin odstąpienia od umowy upłynął.");
      await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.odstapienie", obiekt: "ZamowienieKlienta", obiektId: zam.id, zmiany: { kto: "klient", ip, kiedy: teraz.toISOString() } } });
    }
    return w.zmieniono;
  }, OPCJE_TX).catch((e) => { if (e instanceof BladSprzedazy) return e; throw e; });
  if (r instanceof BladSprzedazy) return { ok: false, blad: r.message };
  if (!r) return { ok: false, blad: "Status zamówienia zmienił się – odśwież stronę." };
  await dostarczCrm();
  if (zam.email) {
    await poZapisie(async () => {
      const t = potwierdzenieOdstapienia({ numer: zam.numer, kiedy: dataGodzina(teraz), link: await linkStrefy(zapytanieId) });
      await wyslijEmail({ ...t, do: zam.email!, zapytanieId });
    });
  }
  return { ok: true };
}

// ───────── Panel nadzoru ─────────

export async function zmienStatusPanel(id: string, na: StatusZamowieniaKlienta, s: Sesja, uwaga: string, dostarczono?: Date): Promise<Wynik> {
  const zam = await db().zamowienieKlienta.findUnique({ where: { id } });
  if (!zam) return { ok: false, blad: "Nie znaleziono zamówienia." };
  try {
    const zmieniono = await db().$transaction(async (tx) => {
      const saldo = await saldoZamowienia(tx, id);
      const teraz = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id }, select: { status: true } });
      const w = sprawdzZmianeStatusu(teraz.status, na, saldo);
      if (!w.ok) throw new BladSprzedazy("KONFLIKT", w.blad);
      // Data dostawy z formularza (domyślnie dziś) – od niej liczy się termin odstąpienia.
      const dane: Prisma.ZamowienieKlientaUpdateInput = na === "DOSTARCZONE" ? { dostarczono: dostarczono ?? zam.dostarczono ?? new Date() } : {};
      if (na === "ANULOWANE") await tx.platnoscKlienta.updateMany({ where: { zamowienieId: id, status: "OCZEKUJE" }, data: { status: "ANULOWANA" } });
      return (await zmienStatusKlientaTx(tx, { zamowienieId: id, z: [teraz.status], na, kto: s.email, uwaga, dane })).zmieniono;
    }, OPCJE_TX);
    if (!zmieniono) return { ok: false, blad: "Status zmienił się w międzyczasie – odśwież stronę." };
  } catch (e) {
    if (e instanceof BladSprzedazy) return { ok: false, blad: e.message };
    throw e;
  }
  await dostarczCrm();
  if (zam.email) {
    await poZapisie(async () => {
      const t = zmianaStatusuZamowienia({ numer: zam.numer, status: ETYKIETY_ZAMOWIENIA_KLIENTA[na], link: await linkStrefy(zam.zapytanieId) });
      await wyslijEmail({ ...t, do: zam.email!, zapytanieId: zam.zapytanieId });
    });
  }
  return { ok: true };
}

export async function zwrotPanel(id: string, o: { kwotaGrosze: number; uzasadnienie: string; klucz: string }, s: Sesja): Promise<Wynik<{ nowy: boolean }>> {
  try {
    const r = await db().$transaction(async (tx) => {
      const w = await zaksiegujZwrot(tx, { zamowienieId: id, ...o, kto: s.email });
      if (w.nowy) {
        await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.zwrot", obiekt: "ZamowienieKlienta", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, kwotaGrosze: o.kwotaGrosze, uzasadnienie: o.uzasadnienie.trim(), saldoPoGrosze: w.saldoGrosze } } });
        await zapiszZdarzenieCrm(tx, { rodzaj: "zamowienie.zwrot", zamowienieId: id, klucz: `zwrot:${w.wpis.id}`, szczegoly: { kwotaGrosze: o.kwotaGrosze } });
      }
      return w;
    }, OPCJE_TX);
    await dostarczCrm();
    return { ok: true, nowy: r.nowy };
  } catch (e) {
    if (e instanceof BladSprzedazy) return { ok: false, blad: e.message };
    throw e;
  }
}

/** Nadzór zamyka wpłatę do wyjaśnienia: zwrócona klientowi albo wyjaśniona (np. zaksięgowana ręcznie po kontakcie). */
export async function rozpatrzWplateDoWyjasnienia(id: string, na: "ZWROCONA" | "WYJASNIONA", s: Sesja): Promise<Wynik> {
  const n = await db().$transaction(async (tx) => {
    const r = await tx.wplataDoWyjasnienia.updateMany({ where: { id, status: "DO_WYJASNIENIA" }, data: { status: na, rozpatrzono: new Date(), rozpatrzyl: s.email } });
    if (r.count) await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.wplata.doWyjasnienia.rozpatrzona", obiekt: "WplataDoWyjasnienia", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, po: na } } });
    return r.count;
  });
  return n ? { ok: true } : { ok: false, blad: "Wpłata została już rozpatrzona." };
}

/** Zamówienie towaru w hurtowni z dostawą na adres klienta; wysyłka e-mailem (skrzynka nadawcza – atrapa dostawcy). */
export async function zamowWHurtowni(id: string, hurtowniaId: string, s: Sesja): Promise<Wynik<{ hurtowniaZamowienieId: string; komunikat: string }>> {
  const zam = await db().zamowienieKlienta.findUnique({ where: { id }, include: { zapytanie: { select: { numer: true } } } });
  if (!zam) return { ok: false, blad: "Nie znaleziono zamówienia." };
  if (zam.status !== "OPLACONE") return { ok: false, blad: "Do hurtowni zamawiamy dopiero opłacone w całości zamówienie." };
  if (!zam.odbiorca || !zam.ulica || !zam.kodPocztowy || !zam.miejscowosc || !zam.telefon) return { ok: false, blad: "Brak pełnego adresu dostawy." };
  const adres: AdresDostawy = { odbiorca: zam.odbiorca, ulica: zam.ulica, kodPocztowy: zam.kodPocztowy, miejscowosc: zam.miejscowosc, telefon: zam.telefon };
  // Status OPLACONE, brak aktywnego zamówienia w hurtowni i wpłaty testowe – sprawdzane ponownie pod blokadą w transakcji.
  const u = await utworzZamowienie({ numerZapytania: zam.zapytanie.numer, hurtowniaId, sesja: s, zamowienieKlienta: { id, adres } });
  if (!u.ok) return u;
  const doWyslania = await zmienStatusZamowienia(u.id, "DO_WYSLANIA", s, `zamówienie klienta ${zam.numer}`);
  if (!doWyslania.ok) return { ok: true, hurtowniaZamowienieId: u.id, komunikat: `Utworzono szkic zamówienia w hurtowni, ale nie można go wysłać: ${doWyslania.blad}` };
  const wyslane = await zmienStatusZamowienia(u.id, "WYSLANE", s);
  await dostarczCrm();
  if (!wyslane.ok) return { ok: true, hurtowniaZamowienieId: u.id, komunikat: `Zamówienie w hurtowni czeka na wysłanie: ${wyslane.blad}` };
  return { ok: true, hurtowniaZamowienieId: u.id, komunikat: wyslane.komunikat ?? "Wysłano zamówienie do hurtowni." };
}

/** Raport marży zamówienia: koszt z zamówienia w hurtowni (gdy ma wszystkie ceny), inaczej z migawki cen zakupu. */
export function marzaZamowienia(zam: {
  pozycje: { ilosc: Prisma.Decimal; cenaBrutto: Prisma.Decimal; cenaNetto: Prisma.Decimal | null; vatProc: Prisma.Decimal | null; cenaZakupuNetto: Prisma.Decimal | null }[];
  zamowieniaHurtowni?: { status: string; pozycje: { ilosc: Prisma.Decimal; cenaZakupuNetto: Prisma.Decimal | null }[] }[];
}) {
  const h = (zam.zamowieniaHurtowni ?? []).find((x) => x.status !== "ANULOWANE");
  const kosztH = h ? sumaNetto(h.pozycje.map((p) => ({ ilosc: p.ilosc.toNumber(), cenaZakupuNetto: p.cenaZakupuNetto?.toNumber() ?? null }))) : null;
  return raportMarzy(zam.pozycje, kosztH);
}

// ───────── CRM ─────────

const kanalCrm = kanalZdarzenCrmMock();
/** Dostarczenie zdarzeń po zatwierdzeniu transakcji; błąd nie przerywa operacji (zostaje w kolejce dla crona). */
export async function dostarczCrm() {
  try {
    return await dostarczZdarzeniaCrm(db(), kanalCrm, { limit: 20 });
  } catch (e) {
    console.error("CRM: dostarczenie zdarzeń nie powiodło się.", (e as Error).message);
    return [];
  }
}
