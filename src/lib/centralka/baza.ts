import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { widocznyKontakt } from "@/lib/zapytania/przejscia";
import type { OperatorVoip } from "./operator";
import { nagrywajPolaczenie, scalCentralke, KLUCZ_CENTRALKI, type UstawieniaCentralki } from "./ustawienia";
import { KONCOWE, zastosujZdarzenie, type StanPolaczenia, type ZdarzenieOperatora } from "./zdarzenia";

/**
 * Centralka (15j) – operacje na bazie. Klient bazy i operator przekazywane z zewnątrz (testy, serwer).
 * Zasady: dzwonić może tylko instalator, któremu przydzielono zapytanie, i dopiero po przyjęciu (ta sama reguła co dane
 * kontaktowe – opłata za zapytanie jest pobierana przy przyjęciu). Pierwsze połączenie = pierwszy kontakt (czas reakcji, 15a);
 * pierwsze odebrane połączenie przy statusie „Przyjęte” zmienia status na „Kontakt z klientem”.
 */

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };

const audyt = (tx: Prisma.TransactionClient, akcja: string, obiektId: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt: "Zapytanie", obiektId, zmiany: zmiany as Prisma.InputJsonValue } });

export async function wczytajCentralke(p: PrismaClient | Prisma.TransactionClient): Promise<UstawieniaCentralki> {
  const k = await p.konfiguracja.findUnique({ where: { klucz: KLUCZ_CENTRALKI } });
  return scalCentralke(k?.wartosc);
}

const WYLACZONA = "Centralka jest wyłączona przez nadzór.";

async function zapytanieInstalatora(p: PrismaClient, instalatorId: string, numer: string) {
  const z = await p.zapytanie.findUnique({ where: { numer }, include: { instalator: { select: { telefon: true } } } });
  return z && z.instalatorId === instalatorId ? z : null;
}

/** „Zadzwoń” z panelu instalatora: operator łączy najpierw instalatora, potem klienta. Numer klienta nie trafia do logów. */
export async function zadzwon(p: PrismaClient, o: { instalatorId: string; numer: string; kto: string; operator: OperatorVoip; teraz?: Date }): Promise<Wynik<{ id: string; nagrywane: boolean }>> {
  const u = await wczytajCentralke(p);
  if (!u.wlaczony) return { ok: false, blad: WYLACZONA };
  const z = await zapytanieInstalatora(p, o.instalatorId, o.numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (!widocznyKontakt(z.status)) return { ok: false, blad: "Zadzwonić można po przyjęciu zapytania." };
  if (z.status === "WYGRANA" || z.status === "PRZEGRANA") return { ok: false, blad: "Zapytanie jest zamknięte." };
  if (z.zanonimizowano) return { ok: false, blad: "Dane klienta zostały usunięte (RODO)." };
  const tel = z.instalator?.telefon?.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "") ?? "";
  if (!/^\d{9}$/.test(tel)) return { ok: false, blad: "Uzupełnij numer telefonu firmy w zakładce „Firma” – centralka dzwoni najpierw na ten numer." };
  const teraz = o.teraz ?? new Date();
  // Jedno trwające połączenie na zapytanie (ochrona przed wielokrotnym kliknięciem).
  const trwa = await p.polaczenieTelefoniczne.findFirst({ where: { zapytanieId: z.id, status: { notIn: KONCOWE }, rozpoczeto: { gte: new Date(teraz.getTime() - 15 * 60_000) } } });
  if (trwa) return { ok: false, blad: "Połączenie z tym klientem jest w toku. Poczekaj na jego zakończenie." };

  const nagrywane = nagrywajPolaczenie(u);
  const { zewnetrzneId } = await o.operator.polacz({ numerInstalatora: `+48${tel}`, numerKlienta: `+48${z.telefon}`, komunikatNagrywania: nagrywane ? u.komunikatNagrywania : null, idKorelacji: z.id });
  const pol = await p.$transaction(async (tx) => {
    const pol = await tx.polaczenieTelefoniczne.create({
      data: { zapytanieId: z.id, instalatorId: o.instalatorId, kierunek: "z_panelu", operator: o.operator.nazwa, zewnetrzneId, rozpoczeto: teraz, nagrywane, kto: o.kto, demo: o.operator.atrapa },
    });
    await tx.zapytanie.updateMany({ where: { id: z.id, pierwszyKontakt: null }, data: { pierwszyKontakt: teraz } });
    await audyt(tx, "centralka.polaczenie", z.id, { kto: o.kto, polaczenieId: pol.id, operator: o.operator.nazwa, nagrywane });
    return pol;
  });
  return { ok: true, id: pol.id, nagrywane };
}

/** Numer pośredniczący przypisany do zapytania (klient i instalator dzwonią przez centralkę). Ponowne wywołanie zwraca ten sam numer. */
export async function numerPosredniczacy(p: PrismaClient, o: { instalatorId: string; numer: string; kto: string; operator: OperatorVoip }): Promise<Wynik<{ numer: string }>> {
  const u = await wczytajCentralke(p);
  if (!u.wlaczony) return { ok: false, blad: WYLACZONA };
  const z = await zapytanieInstalatora(p, o.instalatorId, o.numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (!widocznyKontakt(z.status)) return { ok: false, blad: "Numer pośredniczący jest dostępny po przyjęciu zapytania." };
  const ist = await p.numerPosredniczacy.findUnique({ where: { zapytanieId: z.id } });
  if (ist && !ist.zwolniono) return { ok: true, numer: ist.numer };
  const { numer } = await o.operator.przydzielNumer(z.id);
  await p.$transaction(async (tx) => {
    await tx.numerPosredniczacy.upsert({
      where: { zapytanieId: z.id },
      update: { numer, operator: o.operator.nazwa, przydzielono: new Date(), zwolniono: null, demo: o.operator.atrapa },
      create: { zapytanieId: z.id, numer, operator: o.operator.nazwa, demo: o.operator.atrapa },
    });
    await audyt(tx, "centralka.numer", z.id, { kto: o.kto, operator: o.operator.nazwa });
  });
  return { ok: true, numer };
}

export type WynikZdarzenia = { ok: true; zmiana: boolean; polaczenieId: string } | { ok: false; kod: 404 | 409; blad: string };

/**
 * Obsługa zdarzenia od operatora (webhook albo symulacja atrapy). Idempotentne: powtórzone zdarzenie nic nie zmienia.
 * Zdarzenie z numerem pośredniczącym i nieznanym id tworzy wpis połączenia przychodzącego.
 */
export async function obsluzZdarzenie(p: PrismaClient, e: ZdarzenieOperatora, operator: OperatorVoip): Promise<WynikZdarzenia> {
  return p.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`polaczenie:${e.idPolaczenia}`}))`;
    let pol = await tx.polaczenieTelefoniczne.findUnique({ where: { zewnetrzneId: e.idPolaczenia } });
    if (!pol && e.numerPosredniczacy) {
      const np = await tx.numerPosredniczacy.findFirst({ where: { numer: e.numerPosredniczacy, zwolniono: null }, include: { zapytanie: { select: { id: true, instalatorId: true } } } });
      if (!np?.zapytanie.instalatorId) return { ok: false, kod: 404, blad: "Nieznany numer pośredniczący." } as const;
      pol = await tx.polaczenieTelefoniczne.create({
        data: { zapytanieId: np.zapytanie.id, instalatorId: np.zapytanie.instalatorId, kierunek: "przez_numer", operator: operator.nazwa, zewnetrzneId: e.idPolaczenia, rozpoczeto: e.kiedy, kto: "centralka", demo: operator.atrapa },
      });
      await tx.zapytanie.updateMany({ where: { id: np.zapytanie.id, pierwszyKontakt: null }, data: { pierwszyKontakt: e.kiedy } });
    }
    if (!pol) return { ok: false, kod: 404, blad: "Nieznane połączenie." } as const;
    const stan: StanPolaczenia = { status: pol.status, odebrane: pol.odebrane, odebrano: pol.odebrano, zakonczono: pol.zakonczono, czasSekund: pol.czasSekund };
    const nowy = zastosujZdarzenie(stan, e);
    if (!nowy) return { ok: true, zmiana: false, polaczenieId: pol.id } as const;
    await tx.polaczenieTelefoniczne.update({ where: { id: pol.id }, data: nowy });
    await audyt(tx, "centralka.status", pol.zapytanieId, { kto: `operator:${operator.nazwa}`, polaczenieId: pol.id, przed: pol.status, po: nowy.status, odebrane: nowy.odebrane, czasSekund: nowy.czasSekund });
    if (nowy.odebrane && !pol.odebrane) {
      // Pierwsza rozmowa z klientem: „Przyjęte” → „Kontakt z klientem” (status pracy instalatora, bez opłat).
      const n = await tx.zapytanie.updateMany({ where: { id: pol.zapytanieId, status: "PRZYJETE" }, data: { status: "KONTAKT" } });
      if (n.count) await audyt(tx, "zapytanie.status", pol.zapytanieId, { kto: "centralka", przed: "PRZYJETE", po: "KONTAKT", powod: "odebrane połączenie przez centralkę" });
    }
    return { ok: true, zmiana: true, polaczenieId: pol.id } as const;
  }, { maxWait: 10_000, timeout: 10_000 });
}
