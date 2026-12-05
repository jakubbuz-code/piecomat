import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { normalizujTelefon } from "@/lib/leady/przyjmij";
import { domyslnaRetencja, granica, polaPoAnonimizacji, type UstawieniaRetencji } from "./retencja";

export const KLUCZ_RETENCJI = "rodo.retencja";

export async function wczytajRetencje(): Promise<UstawieniaRetencji> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_RETENCJI } });
  return { ...domyslnaRetencja, ...((k?.wartosc ?? {}) as Partial<UstawieniaRetencji>) };
}

/** Wyszukanie zapytań osoby po telefonie albo e-mailu (żądanie dostępu / usunięcia danych). */
export async function zapytaniaOsoby(fraza: string) {
  const f = fraza.trim();
  if (!f) return [];
  const email = f.includes("@") ? f.toLowerCase() : null;
  const tel = email ? null : normalizujTelefon(f);
  if (!email && !/^\d{9}$/.test(tel ?? "")) return [];
  return db().zapytanie.findMany({
    where: email ? { email: { equals: email, mode: "insensitive" } } : { telefon: tel! },
    orderBy: { utworzono: "asc" },
    include: { zgody: true, dostarczenia: true, instalator: { select: { nazwa: true } }, zgloszenie: true, przydzialy: true },
  });
}

/** Eksport danych osoby (art. 15 RODO) w JSON. */
export async function eksportDanych(fraza: string, kto: string) {
  const lista = await zapytaniaOsoby(fraza);
  await db().logAudytu.create({ data: { akcja: "rodo.eksport", obiekt: "Zapytanie", zmiany: { kto, zapytan: lista.length, numery: lista.map((z) => z.numer) } } });
  return {
    wygenerowano: new Date().toISOString(),
    administrator: "Piecomat",
    zapytania: lista.map((z) => ({
      numer: z.numer, utworzono: z.utworzono, status: z.status, zanonimizowano: z.zanonimizowano,
      daneKontaktowe: { imie: z.imie, telefon: z.telefon, email: z.email },
      lokalizacja: { kodPocztowy: z.kodPocztowy, wojewodztwo: z.wojewodztwo, powiat: z.powiat },
      daneDomu: z.daneDomu, wynikDoboru: z.wynikDoboru, urzadzenie: { kategoria: z.kategoria, produkt: z.produktSlug, wersja: z.wersja },
      termin: z.termin, zrodlo: z.zrodlo, adresIp: z.ip,
      zgody: z.zgody.map((g) => ({ rodzaj: g.rodzaj, udzielona: g.udzielona, wersjaTresci: g.wersjaTresci, kiedy: g.kiedy, formularz: g.formularz })),
      // Komu przekazano dane (odbiorcy w rozumieniu art. 15 ust. 1 lit. c).
      odbiorcy: [...new Set(z.dostarczenia.filter((d) => d.status === "DOSTARCZONE" || d.status === "MAIL_AWARYJNY").map((d) => d.cel === "piecomat" ? "CRM Piecomat" : d.cel === "nadzor" ? "nadzór Piecomat" : `instalator ${d.cel}`))],
      instalator: z.instalator?.nazwa ?? null,
    })),
  };
}

async function anonimizujWTransakcji(tx: Prisma.TransactionClient, id: string, teraz: Date) {
  const z = await tx.zapytanie.findUnique({ where: { id } });
  if (!z || z.zanonimizowano) return false;
  const p = polaPoAnonimizacji(z.zrodlo, teraz);
  await tx.zapytanie.update({ where: { id }, data: { ...p, zrodlo: p.zrodlo as Prisma.InputJsonValue } });
  await tx.zgoda.updateMany({ where: { zapytanieId: id }, data: { ip: null } });
  await tx.kodSms.deleteMany({ where: { zapytanieId: id } });
  // Treść zgłoszenia niepoprawnego zapytania może zawierać dane klienta (np. numer) – opis usuwamy, decyzja zostaje.
  await tx.zgloszenieNiepoprawne.updateMany({ where: { zapytanieId: id }, data: { opis: null } });
  return true;
}

/** Usunięcie danych na żądanie (art. 17): anonimizacja wszystkich zapytań osoby. */
export async function anonimizujOsobe(fraza: string, kto: string, podstawa: string) {
  const lista = await zapytaniaOsoby(fraza);
  const teraz = new Date();
  let ile = 0;
  for (const z of lista) {
    await db().$transaction(async (tx) => {
      if (await anonimizujWTransakcji(tx, z.id, teraz)) ile++;
      await tx.logAudytu.create({ data: { akcja: "rodo.anonimizacja.zadanie", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto, podstawa, numer: z.numer } } });
    });
  }
  const odbiorcy = [...new Set(lista.flatMap((z) => z.dostarczenia.filter((d) => d.cel && d.cel !== "piecomat" && d.cel !== "nadzor").map((d) => d.cel!)))];
  const firmy = await db().instalator.findMany({ where: { id: { in: odbiorcy } }, select: { nazwa: true } });
  return { ile, numery: lista.map((z) => z.numer), odbiorcy: firmy.map((f) => f.nazwa) };
}

/** Uruchamiane z crona: anonimizacja i usuwanie danych po upływie okresów przechowywania. */
export async function wykonajRetencje(teraz = new Date(), limit = 500) {
  const u = await wczytajRetencje();
  const wynik = { zanonimizowane: 0, usunieteDostarczenia: 0, usunieteKodySms: 0 };
  const gZap = granica(teraz, u.zapytaniaMies, "mies");
  if (gZap) {
    const stare = await db().zapytanie.findMany({ where: { utworzono: { lt: gZap }, zanonimizowano: null }, select: { id: true }, take: limit });
    for (const z of stare) {
      await db().$transaction(async (tx) => { if (await anonimizujWTransakcji(tx, z.id, teraz)) wynik.zanonimizowane++; });
    }
  }
  const gDost = granica(teraz, u.dostarczeniaMies, "mies");
  if (gDost) wynik.usunieteDostarczenia = (await db().dostarczenie.deleteMany({ where: { kiedy: { lt: gDost }, status: { in: ["DOSTARCZONE", "BLAD", "MAIL_AWARYJNY"] } } })).count;
  const gSms = granica(teraz, u.kodySmsDni, "dni");
  if (gSms) wynik.usunieteKodySms = (await db().kodSms.deleteMany({ where: { wygasa: { lt: gSms } } })).count;
  if (wynik.zanonimizowane || wynik.usunieteDostarczenia || wynik.usunieteKodySms) {
    await db().logAudytu.create({ data: { akcja: "rodo.retencja", obiekt: "Konfiguracja", obiektId: KLUCZ_RETENCJI, zmiany: { kto: "system", ...wynik } } });
  }
  return wynik;
}
