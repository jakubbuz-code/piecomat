import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { STREFA_CZASU, dodajDni, dzienWarszawa, koniecDniaWarszawa, poczatekDniaWarszawa } from "@/lib/czas";
import { wyslijEmail } from "@/lib/email/serwer";
import { przypomnienieWniosku } from "@/lib/email/szablony";
import { wczytajModul } from "@/lib/moduly/serwer";
import { przygotujPlik, zapiszSprawdzony } from "@/lib/pliki/serwer";
import { LIMIT_ZDJECIA, TYPY_ZDJEC } from "@/lib/pliki/sygnatury";
import { linkStrefy } from "@/lib/strefa/link";
import { widocznyKontakt, type Wynik } from "@/lib/zapytania/przejscia";
import { braki, checklista, dokumentyScenariusza, przypomniecOBrakach, type Odhaczone } from "./reguly";

/** Limit dokumentów wniosku (osobny od limitu zdjęć zapytania) – granica techniczna przeciw zapchaniu dysku. */
export const MAKS_DOKUMENTOW_WNIOSKU = 40;

/** Kto działa na wniosku: klient (przez token strefy), instalator (tylko przydzielone i przyjęte) albo nadzór. */
export type Aktor = { rodzaj: "klient" } | { rodzaj: "instalator"; instalatorId: string; email: string } | { rodzaj: "nadzor"; email: string };
const kto = (a: Aktor) => (a.rodzaj === "klient" ? "klient" : a.email);

/** Klient nie działa na pozycjach, które przygotowuje instalator (dokument, odhaczenie). */
export const dozwolonaPozycja = (a: Aktor, poz: { dla: string }) => !(a.rodzaj === "klient" && poz.dla === "instalator");
const BLAD_POZYCJI_INSTALATORA = "Ten dokument przygotowuje instalator.";

async function zapytanieDlaAktora(zapytanieId: string, a: Aktor) {
  const z0 = await db().zapytanie.findUnique({ where: { id: zapytanieId }, include: { wniosekDotacji: { include: { dokumenty: { include: { plik: true } } } } } });
  if (!z0 || z0.zanonimizowano) return null;
  if (a.rodzaj === "instalator" && (z0.instalatorId !== a.instalatorId || !widocznyKontakt(z0.status))) return null;
  return z0;
}

const log = (tx: Prisma.TransactionClient, akcja: string, zapytanieId: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: zmiany as Prisma.InputJsonValue } });

export async function rozpocznijWniosek(zapytanieId: string, a: Aktor): Promise<Wynik> {
  const u = await wczytajModul("wnioski");
  if (!u.wlaczony) return { ok: false, blad: "Pomoc we wniosku jest teraz niedostępna." };
  const z0 = await zapytanieDlaAktora(zapytanieId, a);
  if (!z0) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (z0.wniosekDotacji) return { ok: true };
  await db().$transaction(async (tx) => {
    await tx.wniosekDotacji.create({ data: { zapytanieId, etap: u.etapy[0].klucz } });
    await log(tx, "wniosek.utworzenie", zapytanieId, { kto: kto(a) });
  });
  return { ok: true };
}

export const schematWniosku = z.object({
  scenariusz: z.string().max(60),
  etap: z.string().min(1).max(60),
  terminUzupelnienia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
  uwagi: z.string().trim().max(2000),
});

/** Scenariusz, etap, termin i uwagi ustawia instalator albo nadzór (klient widzi status). Historia w LogAudytu. */
export async function ustawWniosek(zapytanieId: string, dane: z.input<typeof schematWniosku>, a: Exclude<Aktor, { rodzaj: "klient" }>): Promise<Wynik> {
  const w = schematWniosku.safeParse(dane);
  if (!w.success) return { ok: false, blad: "Sprawdź pola wniosku." };
  const u = await wczytajModul("wnioski");
  if (!u.etapy.some((e) => e.klucz === w.data.etap)) return { ok: false, blad: "Wybierz etap z listy." };
  if (w.data.scenariusz && !u.scenariusze.some((s) => s.klucz === w.data.scenariusz)) return { ok: false, blad: "Wybierz scenariusz z listy." };
  const z0 = await zapytanieDlaAktora(zapytanieId, a);
  const wn = z0?.wniosekDotacji;
  if (!wn) return { ok: false, blad: "Nie znaleziono wniosku." };
  const po = { scenariusz: w.data.scenariusz || null, etap: w.data.etap, terminUzupelnienia: w.data.terminUzupelnienia ? new Date(`${w.data.terminUzupelnienia}T12:00:00Z`) : null, uwagi: w.data.uwagi || null };
  await db().$transaction(async (tx) => {
    await tx.wniosekDotacji.update({ where: { id: wn.id }, data: po });
    await log(tx, "wniosek.zmiana", zapytanieId, { kto: kto(a), przed: { scenariusz: wn.scenariusz, etap: wn.etap, termin: wn.terminUzupelnienia?.toISOString().slice(0, 10) ?? null }, po: { scenariusz: po.scenariusz, etap: po.etap, termin: w.data.terminUzupelnienia || null } });
  });
  return { ok: true };
}

/** Dokument do pozycji listy wymaganej w scenariuszu wniosku (sygnatura pliku, limit, plik poza public/, status żółty). */
export async function dodajDokument(zapytanieId: string, klucz: string, plik: File, a: Aktor): Promise<Wynik> {
  const u = await wczytajModul("wnioski");
  if (!u.wlaczony) return { ok: false, blad: "Pomoc we wniosku jest teraz niedostępna." };
  const z0 = await zapytanieDlaAktora(zapytanieId, a);
  const wn = z0?.wniosekDotacji;
  if (!wn) return { ok: false, blad: "Nie znaleziono wniosku." };
  const poz = dokumentyScenariusza(u, wn.scenariusz)?.find((d) => d.klucz === klucz);
  if (!poz) return { ok: false, blad: "Wybierz dokument z listy wymaganych." };
  if (!dozwolonaPozycja(a, poz)) return { ok: false, blad: BLAD_POZYCJI_INSTALATORA };
  const p = await przygotujPlik(plik, { dozwolone: TYPY_ZDJEC, maksBajtow: LIMIT_ZDJECIA });
  if (!p.ok) return p;
  return db().$transaction(async (tx): Promise<Wynik> => {
    await tx.$queryRaw`SELECT id FROM "WniosekDotacji" WHERE id = ${wn.id} FOR UPDATE`;
    const ile = await tx.dokumentWniosku.count({ where: { wniosekId: wn.id, plik: { usunieto: null } } });
    if (ile >= MAKS_DOKUMENTOW_WNIOSKU) return { ok: false, blad: `Do wniosku można dodać najwyżej ${MAKS_DOKUMENTOW_WNIOSKU} plików.` };
    const zapis = await zapiszSprawdzony({ plik: p.plik, rodzaj: "dokument_wniosku", zapytanieId, tx });
    await tx.dokumentWniosku.create({ data: { wniosekId: wn.id, klucz, plikId: zapis.id, dodal: kto(a) } });
    await log(tx, "wniosek.dokument", zapytanieId, { kto: kto(a), klucz, plikId: zapis.id });
    return { ok: true };
  });
}

/** Oznaczenie pozycji listy jako gotowej (np. dokument złożony w oryginale) albo cofnięcie. */
export async function odhaczPozycje(zapytanieId: string, klucz: string, gotowe: boolean, a: Aktor): Promise<Wynik> {
  const u = await wczytajModul("wnioski");
  const z0 = await zapytanieDlaAktora(zapytanieId, a);
  const wn = z0?.wniosekDotacji;
  if (!wn) return { ok: false, blad: "Nie znaleziono wniosku." };
  const poz = dokumentyScenariusza(u, wn.scenariusz)?.find((d) => d.klucz === klucz);
  if (!poz) return { ok: false, blad: "Nie ma takiej pozycji na liście." };
  if (!dozwolonaPozycja(a, poz)) return { ok: false, blad: BLAD_POZYCJI_INSTALATORA };
  const o: Odhaczone = { ...((wn.odhaczone ?? {}) as Odhaczone) };
  if (gotowe) o[klucz] = { kto: kto(a), kiedy: new Date().toISOString() };
  else delete o[klucz];
  await db().$transaction(async (tx) => {
    await tx.wniosekDotacji.update({ where: { id: wn.id }, data: { odhaczone: o as Prisma.InputJsonValue } });
    await log(tx, "wniosek.odhaczenie", zapytanieId, { kto: kto(a), klucz, gotowe });
  });
  return { ok: true };
}

/**
 * Cron: przypomnienia klientowi o brakach przed terminem uzupełnienia (najwyżej raz na dobę).
 * Zapytanie zawężone do wniosków w oknie przypomnienia (termin od dziś do dziś + dniPrzypomnienia, czas polski),
 * nieprzypomnianych od doby; stronicowanie kursorem po id.
 */
export async function przypomnieniaWnioskow(teraz = new Date(), strona = 200) {
  const u = await wczytajModul("wnioski");
  const wynik = { wyslano: 0 };
  if (!u.wlaczony || u.dniPrzypomnienia == null) return wynik;
  const dzis = dzienWarszawa(teraz);
  const where: Prisma.WniosekDotacjiWhereInput = {
    terminUzupelnienia: { gte: poczatekDniaWarszawa(dzis), lte: koniecDniaWarszawa(dodajDni(dzis, u.dniPrzypomnienia + 1)) },
    OR: [{ przypomnianoBraki: null }, { przypomnianoBraki: { lte: new Date(teraz.getTime() - 86_400_000) } }],
    zapytanie: { zanonimizowano: null, email: { not: null } },
  };
  let kursor: string | undefined;
  for (;;) {
    const lista = await db().wniosekDotacji.findMany({
      where,
      include: { zapytanie: { select: { id: true, numer: true, email: true } }, dokumenty: { where: { plik: { usunieto: null, status: { not: "CZERWONY" } } }, select: { klucz: true } } },
      orderBy: { id: "asc" },
      take: strona,
      ...(kursor ? { cursor: { id: kursor }, skip: 1 } : {}),
    });
    if (!lista.length) break;
    kursor = lista[lista.length - 1].id;
    for (const wn of lista) {
      const b = braki(checklista(u, wn.scenariusz, "klient", wn.dokumenty, wn.odhaczone as Odhaczone | null));
      if (!przypomniecOBrakach({ termin: wn.terminUzupelnienia, brakow: b.length, ostatnio: wn.przypomnianoBraki }, u, teraz)) continue;
      const n = await db().wniosekDotacji.updateMany({ where: { id: wn.id, przypomnianoBraki: wn.przypomnianoBraki }, data: { przypomnianoBraki: teraz } });
      if (!n.count) continue;
      const t = przypomnienieWniosku({ numerZapytania: wn.zapytanie.numer, termin: wn.terminUzupelnienia!.toLocaleDateString("pl-PL", { timeZone: STREFA_CZASU }), braki: b.map((x) => x.nazwa), link: await linkStrefy(wn.zapytanie.id) });
      await wyslijEmail({ ...t, do: wn.zapytanie.email!, zapytanieId: wn.zapytanie.id }).catch(() => null);
      wynik.wyslano++;
    }
    if (lista.length < strona) break;
  }
  if (wynik.wyslano) await db().logAudytu.create({ data: { akcja: "wnioski.przypomnienia", obiekt: "WniosekDotacji", zmiany: { kto: "system", ...wynik } } });
  return wynik;
}
