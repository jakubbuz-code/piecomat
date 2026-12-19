import "server-only";
import { aktualneTresci } from "@/lib/zgody/serwer";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { StatusSerwisu } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { montazZakonczony, noweZapytanieSerwisowe, przypomnieniePrzegladu } from "@/lib/email/szablony";
import { wczytajModul } from "@/lib/moduly/serwer";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";
import { linkStrefy } from "@/lib/strefa/link";
import { STREFA_CZASU, dzienWarszawa } from "@/lib/czas";
import { widocznyKontakt, type Wynik } from "@/lib/zapytania/przejscia";
import { aktualnaZgoda, decyzjaPrzypomnienia, interwalPrzegladu, oknoBazyPrzegladu, sprawdzZmianeSerwisu, terminPrzegladu } from "./reguly";

export const ZGODA_PRZEGLADY = "przypomnienia_przeglady";
const data = (d: Date) => d.toLocaleDateString("pl-PL", { timeZone: STREFA_CZASU });

export const schematMontazu = z.object({
  dataMontazu: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę montażu."),
  urzadzenie: z.string().trim().min(3, "Podaj producenta i model urządzenia.").max(200),
  numerSeryjny: z.string().trim().max(100),
});

/** Instalator oznacza montaż jako zakończony: zapis urządzenia, daty montażu i instalatora (15c), prośba o opinię (15b). */
export async function zakonczMontaz(instalatorId: string, numer: string, dane: z.input<typeof schematMontazu>, kto: string, teraz = new Date()): Promise<Wynik> {
  const w = schematMontazu.safeParse(dane);
  if (!w.success) return { ok: false, blad: w.error.issues[0].message };
  const dataMontazu = new Date(`${w.data.dataMontazu}T12:00:00Z`);
  if (Number.isNaN(dataMontazu.getTime()) || dataMontazu.getTime() > teraz.getTime() + 86_400_000) return { ok: false, blad: "Data montażu nie może być z przyszłości." };
  const z0 = await db().zapytanie.findUnique({ where: { numer }, include: { instalacja: true } });
  if (!z0 || z0.instalatorId !== instalatorId) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (z0.zanonimizowano) return { ok: false, blad: "Dane zapytania zostały usunięte." };
  if (z0.instalacja) return { ok: false, blad: "Montaż został już zapisany." };
  if (!widocznyKontakt(z0.status) || z0.status === "PRZEGRANA") return { ok: false, blad: "Montaż można zapisać po przyjęciu zapytania (nie dla zapytań zamkniętych)." };
  if (dataMontazu.getTime() < z0.utworzono.getTime() - 86_400_000) return { ok: false, blad: "Data montażu nie może być wcześniejsza niż data zapytania." };

  await db().$transaction(async (tx) => {
    await tx.instalacja.create({ data: { zapytanieId: z0.id, instalatorId, produktSlug: z0.produktSlug, urzadzenie: w.data.urzadzenie, numerSeryjny: w.data.numerSeryjny || null, dataMontazu, zglosil: kto, demo: z0.demo } });
    await tx.zapytanie.update({ where: { id: z0.id }, data: { status: "MONTAZ_ZAKONCZONY" } });
    await tx.logAudytu.create({ data: { akcja: "zapytanie.status", obiekt: "Zapytanie", obiektId: z0.id, zmiany: { kto, przed: z0.status, po: "MONTAZ_ZAKONCZONY", powod: null } } });
    await tx.logAudytu.create({ data: { akcja: "instalacja.zapis", obiekt: "Zapytanie", obiektId: z0.id, zmiany: { kto, urzadzenie: w.data.urzadzenie, dataMontazu: w.data.dataMontazu } } });
  });
  await zapiszZdarzenie("MONTAZ", { kategoria: z0.kategoria, wojewodztwo: z0.wojewodztwo });
  if (z0.email) {
    const opinie = await wczytajModul("opinie");
    const t = montazZakonczony({ numer: z0.numer, imie: z0.imie, urzadzenie: w.data.urzadzenie, link: await linkStrefy(z0.id), prosbaOOpinie: opinie.zbieranie });
    await wyslijEmail({ ...t, do: z0.email, zapytanieId: z0.id }).catch((e) => console.error("E-mail po montażu:", e instanceof Error ? e.message : e));
  }
  return { ok: true };
}

type InstalacjaZDanymi = Prisma.InstalacjaGetPayload<{ include: { zapytanie: { include: { zgody: true } }; przypomnienia: true; zapytaniaSerwisowe: true } }>;

/** Termin i stan przypomnień instalacji (wspólne dla crona i strefy klienta). */
export async function stanPrzegladu(i: InstalacjaZDanymi, u?: Awaited<ReturnType<typeof wczytajModul<"przeglady">>>) {
  const ust = u ?? (await wczytajModul("przeglady"));
  const produkt = i.produktSlug ? await db().produkt.findUnique({ where: { slug: i.produktSlug }, select: { interwalPrzegladuMies: true, interwalPrzegladuZrodlo: true, interwalPrzegladuStrona: true } }) : null;
  const interwal = interwalPrzegladu(produkt?.interwalPrzegladuMies, ust);
  const termin = terminPrzegladu(i.dataMontazu, i.ostatniPrzeglad, interwal);
  const zgoda = aktualnaZgoda(i.zapytanie.zgody, ZGODA_PRZEGLADY);
  // Anulowane zapytanie serwisowe nie blokuje ponownego potwierdzenia ani przypomnień.
  const serwis = termin ? i.zapytaniaSerwisowe.find((s) => s.status !== "ANULOWANE" && s.terminPrzegladu.getTime() === termin.getTime()) ?? null : null;
  const wyslane = termin ? i.przypomnienia.filter((p) => p.terminPrzegladu.getTime() === termin.getTime()) : [];
  return { ustawienia: ust, interwal, termin, zgoda, serwis, wyslane, produkt };
}

const zDanymi = { zapytanie: { include: { zgody: true } }, przypomnienia: true, zapytaniaSerwisowe: true } as const;

/**
 * Cron: przypomnienia o przeglądach (e-mail przez nadawcę-atrapę). Wysyłka idempotentna (unikalny numer przypomnienia).
 * Zapytanie zawężone do instalacji, których data bazowa (ostatni przegląd albo montaż) daje termin w oknie przypomnień
 * dla najkrótszego i najdłuższego używanego interwału; stronicowanie kursorem po id.
 */
export async function wyslijPrzypomnieniaPrzegladow(teraz = new Date(), strona = 200) {
  const u = await wczytajModul("przeglady");
  const wynik = { sprawdzono: 0, wyslano: 0 };
  if (!u.wlaczony || u.dniPrzed == null) return wynik;
  const agr = await db().produkt.aggregate({ where: { interwalPrzegladuMies: { gt: 0 } }, _min: { interwalPrzegladuMies: true }, _max: { interwalPrzegladuMies: true } });
  const okno = oknoBazyPrzegladu([agr._min.interwalPrzegladuMies, agr._max.interwalPrzegladuMies, u.interwalDomyslnyMies], u, teraz);
  if (!okno) return wynik;
  const where: Prisma.InstalacjaWhereInput = {
    przypomnieniaWylaczone: null,
    zapytanie: { zanonimizowano: null, email: { not: null } },
    OR: [
      { ostatniPrzeglad: null, dataMontazu: { gte: okno.od, lte: okno.do } },
      { ostatniPrzeglad: { gte: okno.od, lte: okno.do } },
    ],
  };
  let kursor: string | undefined;
  for (;;) {
    const lista = await db().instalacja.findMany({ where, include: zDanymi, orderBy: { id: "asc" }, take: strona, ...(kursor ? { cursor: { id: kursor }, skip: 1 } : {}) });
    if (!lista.length) break;
    kursor = lista[lista.length - 1].id;
    for (const i of lista) {
      wynik.sprawdzono++;
      const s = await stanPrzegladu(i, u);
      const d = decyzjaPrzypomnienia({ termin: s.termin, zgoda: s.zgoda, wylaczone: !!i.przypomnieniaWylaczone, potwierdzone: !!s.serwis, wyslane: s.wyslane.map((p) => p.wyslano) }, u, teraz);
      if (!d.wyslij || !s.termin) continue;
      try {
        await db().przypomnieniePrzegladu.create({ data: { instalacjaId: i.id, terminPrzegladu: s.termin, numer: d.numer, wyslano: teraz } });
      } catch {
        continue; // równoległy cron już wysłał to przypomnienie
      }
      const t = przypomnieniePrzegladu({ imie: i.zapytanie.imie, urzadzenie: i.urzadzenie, termin: data(s.termin), link: await linkStrefy(i.zapytanieId), numer: d.numer });
      const e = await wyslijEmail({ ...t, do: i.zapytanie.email!, zapytanieId: i.zapytanieId }).catch(() => null);
      await db().przypomnieniePrzegladu.update({ where: { instalacjaId_terminPrzegladu_numer: { instalacjaId: i.id, terminPrzegladu: s.termin, numer: d.numer } }, data: { wiadomoscId: e?.id ?? null } });
      wynik.wyslano++;
    }
    if (lista.length < strona) break;
  }
  if (wynik.wyslano) await db().logAudytu.create({ data: { akcja: "przeglady.przypomnienia", obiekt: "Instalacja", zmiany: { kto: "system", ...wynik } } });
  return wynik;
}

/** „Potwierdzam, chcę umówić przegląd” – dopiero to tworzy zapytanie serwisowe dla instalatora. */
export async function potwierdzPrzeglad(zapytanieId: string): Promise<Wynik> {
  const i = await db().instalacja.findUnique({ where: { zapytanieId }, include: { ...zDanymi, instalator: { select: { email: true } } } });
  if (!i || i.zapytanie.zanonimizowano) return { ok: false, blad: "Brak zapisanego montażu." };
  const s = await stanPrzegladu(i);
  if (!s.ustawienia.wlaczony) return { ok: false, blad: "Przeglądy są teraz niedostępne." };
  if (!s.termin) return { ok: false, blad: "Termin przeglądu nie jest jeszcze ustalony (brak interwału producenta)." };
  if (s.serwis) return { ok: false, blad: "Przegląd został już potwierdzony – instalator skontaktuje się w sprawie terminu." };
  const termin = s.termin;
  // Unikalny klucz (instalacja, termin): anulowane zapytanie serwisowe dla tego terminu jest wznawiane, nie tworzone od nowa.
  const ok = await db().$transaction(async (tx) => {
    const n = await tx.zapytanieSerwisowe.updateMany({
      where: { instalacjaId: i.id, terminPrzegladu: termin, status: "ANULOWANE" },
      data: { status: "NOWE", instalatorId: i.instalatorId, umowiono: null, wykonano: null, notatka: null },
    });
    if (!n.count) {
      const juz = await tx.zapytanieSerwisowe.findUnique({ where: { instalacjaId_terminPrzegladu: { instalacjaId: i.id, terminPrzegladu: termin } } });
      if (juz) return false;
      await tx.zapytanieSerwisowe.create({ data: { instalacjaId: i.id, instalatorId: i.instalatorId, terminPrzegladu: termin } });
    }
    await tx.logAudytu.create({ data: { akcja: "serwis.potwierdzenie", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient", termin: termin.toISOString(), wznowione: n.count > 0 } } });
    return true;
  }).catch(() => false); // równoległe potwierdzenie: konflikt unikalnego klucza
  if (!ok) return { ok: false, blad: "Przegląd został już potwierdzony." };
  if (i.instalator.email) {
    const t = noweZapytanieSerwisowe({ urzadzenie: i.urzadzenie, termin: data(termin), linkPanelu: `${adresStrony()}/instalator/serwis` });
    await wyslijEmail({ ...t, do: i.instalator.email, instalatorId: i.instalatorId, zapytanieId }).catch(() => null);
  }
  return { ok: true };
}

/** Wyłączenie / ponowne włączenie przypomnień przez klienta (jedno kliknięcie). Każda zmiana = wpis w logu zgód. */
export async function ustawPrzypomnienia(zapytanieId: string, wlacz: boolean, ip: string | null, wersjaZgody?: number): Promise<Wynik> {
  const z0 = await db().zapytanie.findUnique({ where: { id: zapytanieId }, include: { instalacja: true } });
  if (!z0 || z0.zanonimizowano) return { ok: false, blad: "Nie znaleziono zapytania." };
  // Wersja treści, którą klient widział (pole ukryte, sprawdzone przez wersjeDoLogu); bez niej – aktualna.
  const wersjaTresci = wersjaZgody ?? (await aktualneTresci([ZGODA_PRZEGLADY]))[ZGODA_PRZEGLADY]?.wersja ?? 1;
  await db().$transaction(async (tx) => {
    await tx.zgoda.create({ data: { zapytanieId, rodzaj: ZGODA_PRZEGLADY, wersjaTresci, udzielona: wlacz, ip, formularz: "strefa-klienta" } });
    if (z0.instalacja) await tx.instalacja.update({ where: { id: z0.instalacja.id }, data: { przypomnieniaWylaczone: wlacz ? null : new Date() } });
    await tx.logAudytu.create({ data: { akcja: wlacz ? "przeglady.przypomnienia.wlaczone" : "przeglady.przypomnienia.wylaczone", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient" } } });
  });
  return { ok: true };
}

export const schematSerwisu = z.object({
  status: z.enum(["NOWE", "UMOWIONE", "WYKONANE", "ANULOWANE"]),
  umowiono: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
  notatka: z.string().trim().max(1000),
});

/** Instalator (tylko swoje) albo nadzór (instalatorId = null) zmienia status zapytania serwisowego. Wykonanie przesuwa kolejny termin. */
export async function zmienSerwis(instalatorId: string | null, id: string, dane: z.input<typeof schematSerwisu>, kto: string, teraz = new Date()): Promise<Wynik> {
  const w = schematSerwisu.safeParse(dane);
  if (!w.success) return { ok: false, blad: "Sprawdź status i datę." };
  const s = await db().zapytanieSerwisowe.findUnique({ where: { id }, include: { instalacja: true } });
  if (!s || (instalatorId && s.instalatorId !== instalatorId)) return { ok: false, blad: "Nie znaleziono zapytania serwisowego." };
  const b = sprawdzZmianeSerwisu(s.status, w.data.status, w.data.umowiono, teraz);
  if (b) return { ok: false, blad: b };
  const dzien = w.data.umowiono ? new Date(`${w.data.umowiono}T12:00:00Z`) : null;
  // Ponowny zapis „wykonane” bez daty nie przesuwa daty wykonania.
  const wykonano = w.data.status === "WYKONANE" ? dzien ?? s.wykonano ?? new Date(`${dzienWarszawa(teraz)}T12:00:00Z`) : null;
  await db().$transaction(async (tx) => {
    await tx.zapytanieSerwisowe.update({ where: { id }, data: { status: w.data.status as StatusSerwisu, umowiono: dzien, wykonano, notatka: w.data.notatka || null } });
    if (wykonano) await tx.instalacja.update({ where: { id: s.instalacjaId }, data: { ostatniPrzeglad: wykonano } });
    await tx.logAudytu.create({ data: { akcja: "serwis.status", obiekt: "Zapytanie", obiektId: s.instalacja.zapytanieId, zmiany: { kto, przed: s.status, po: w.data.status, umowiono: w.data.umowiono || null } } });
  });
  return { ok: true };
}

export const schematInterwalu = z.object({
  mies: z.coerce.number().int().min(1).max(120).nullable(),
  zrodlo: z.string().trim().url("Podaj adres dokumentu producenta (DTR / warunki gwarancji).").max(500).nullable(),
  strona: z.coerce.number().int().min(1).max(5000).nullable(),
});

/** Interwał przeglądu z DTR produktu (nadzór). Wartość bez źródła jest odrzucana – zasada: każda wartość ma source_url. */
export async function ustawInterwalProduktu(slug: string, dane: { mies: string; zrodlo: string; strona: string }, kto: string): Promise<Wynik> {
  const pusty = (v: string) => (v.trim() === "" ? null : v.trim());
  const w = schematInterwalu.safeParse({ mies: pusty(dane.mies), zrodlo: pusty(dane.zrodlo), strona: pusty(dane.strona) });
  if (!w.success) return { ok: false, blad: w.error.issues[0].message };
  if (w.data.mies != null && !w.data.zrodlo) return { ok: false, blad: "Interwał wymaga źródła (adres DTR / warunków gwarancji)." };
  const p = await db().produkt.findUnique({ where: { slug } });
  if (!p) return { ok: false, blad: "Nie znaleziono produktu." };
  await db().$transaction([
    db().produkt.update({ where: { id: p.id }, data: { interwalPrzegladuMies: w.data.mies, interwalPrzegladuZrodlo: w.data.zrodlo, interwalPrzegladuStrona: w.data.strona } }),
    db().logAudytu.create({ data: { akcja: "produkt.interwalPrzegladu", obiekt: "Produkt", obiektId: p.id, zmiany: { kto, przed: p.interwalPrzegladuMies, po: w.data.mies, zrodlo: w.data.zrodlo, strona: w.data.strona } } }),
  ]);
  return { ok: true };
}
