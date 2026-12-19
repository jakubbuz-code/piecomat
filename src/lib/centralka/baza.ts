import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { widocznyKontakt } from "@/lib/zapytania/przejscia";
import type { OperatorVoip } from "./operator";
import { nagrywajPolaczenie, scalCentralke, KLUCZ_CENTRALKI, type UstawieniaCentralki } from "./ustawienia";
import { KONCOWE, zastosujZdarzenie, type StanPolaczenia, type ZdarzenieOperatora } from "./zdarzenia";

/**
 * Centralka (15j) – operacje na bazie. Klient bazy i operator przekazywane z zewnątrz (testy, serwer).
 * Zasady: dzwonić może tylko instalator, któremu przydzielono zapytanie, i dopiero po przyjęciu (ta sama reguła co dane
 * kontaktowe – opłata za zapytanie jest pobierana przy przyjęciu). Pierwsze odebrane połączenie z panelu = pierwszy kontakt (czas reakcji, 15a);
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

const ZAMKNIETE = new Set(["WYGRANA", "PRZEGRANA"]);
const ZAMKNIETE_BLAD = "Zapytanie jest zamknięte.";
const RODO_BLAD = "Dane klienta zostały usunięte (RODO).";
/** Blokada transakcyjna na zapytanie – „zadzwoń” i numer pośredniczący nie mogą biec równolegle dla tego samego zapytania. */
const zablokuj = (tx: Prisma.TransactionClient, zapytanieId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`centralka:${zapytanieId}`}))`;
const OPCJE_TX = { maxWait: 10_000, timeout: 20_000 };

/** Wspólne warunki „zadzwoń” i numeru pośredniczącego: przyjęte, niezamknięte, dane klienta nieusunięte. */
function sprawdzZapytanie(z: { status: Parameters<typeof widocznyKontakt>[0]; zanonimizowano: Date | null }, poPrzyjeciu: string): string | null {
  if (!widocznyKontakt(z.status)) return poPrzyjeciu;
  if (ZAMKNIETE.has(z.status)) return ZAMKNIETE_BLAD;
  if (z.zanonimizowano) return RODO_BLAD;
  return null;
}

/**
 * „Zadzwoń” z panelu instalatora: operator łączy najpierw instalatora, potem klienta. Numer klienta nie trafia do logów.
 * Sprawdzenie trwającego połączenia, zlecenie operatorowi i zapis w jednej transakcji z blokadą na zapytanie
 * (dwa równoległe kliknięcia nie zlecą dwóch połączeń). Pierwszy kontakt zapisuje dopiero odebrane połączenie (webhook).
 */
export async function zadzwon(p: PrismaClient, o: { instalatorId: string; numer: string; kto: string; operator: OperatorVoip; teraz?: Date }): Promise<Wynik<{ id: string; nagrywane: boolean }>> {
  const u = await wczytajCentralke(p);
  if (!u.wlaczony) return { ok: false, blad: WYLACZONA };
  const z0 = await zapytanieInstalatora(p, o.instalatorId, o.numer);
  if (!z0) return { ok: false, blad: "Nie znaleziono zapytania." };
  const b0 = sprawdzZapytanie(z0, "Zadzwonić można po przyjęciu zapytania.");
  if (b0) return { ok: false, blad: b0 };
  const tel = z0.instalator?.telefon?.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "") ?? "";
  if (!/^\d{9}$/.test(tel)) return { ok: false, blad: "Uzupełnij numer telefonu firmy w zakładce „Firma” – centralka dzwoni najpierw na ten numer." };
  const teraz = o.teraz ?? new Date();
  const nagrywane = nagrywajPolaczenie(u);

  return p.$transaction(async (tx) => {
    await zablokuj(tx, z0.id);
    // Stan po blokadzie: zapytanie mogło zostać zamknięte albo zanonimizowane w międzyczasie.
    const z = await tx.zapytanie.findUnique({ where: { id: z0.id }, select: { id: true, status: true, zanonimizowano: true, telefon: true, instalatorId: true } });
    if (!z || z.instalatorId !== o.instalatorId) return { ok: false, blad: "Nie znaleziono zapytania." } as const;
    const b = sprawdzZapytanie(z, "Zadzwonić można po przyjęciu zapytania.");
    if (b) return { ok: false, blad: b } as const;
    // Jedno trwające połączenie na zapytanie (ochrona przed wielokrotnym kliknięciem).
    const trwa = await tx.polaczenieTelefoniczne.findFirst({ where: { zapytanieId: z.id, status: { notIn: KONCOWE }, rozpoczeto: { gte: new Date(teraz.getTime() - 15 * 60_000) } } });
    if (trwa) return { ok: false, blad: "Połączenie z tym klientem jest w toku. Poczekaj na jego zakończenie." } as const;
    const { zewnetrzneId } = await o.operator.polacz({ numerInstalatora: `+48${tel}`, numerKlienta: `+48${z.telefon}`, komunikatNagrywania: nagrywane ? u.komunikatNagrywania : null, idKorelacji: z.id });
    const pol = await tx.polaczenieTelefoniczne.create({
      data: { zapytanieId: z.id, instalatorId: o.instalatorId, kierunek: "z_panelu", operator: o.operator.nazwa, zewnetrzneId, rozpoczeto: teraz, nagrywane, kto: o.kto, demo: o.operator.atrapa },
    });
    await audyt(tx, "centralka.polaczenie", z.id, { kto: o.kto, polaczenieId: pol.id, operator: o.operator.nazwa, nagrywane });
    return { ok: true, id: pol.id, nagrywane } as const;
  }, OPCJE_TX);
}

/** Numer pośredniczący przypisany do zapytania (klient i instalator dzwonią przez centralkę). Ponowne wywołanie zwraca ten sam numer. */
export async function numerPosredniczacy(p: PrismaClient, o: { instalatorId: string; numer: string; kto: string; operator: OperatorVoip }): Promise<Wynik<{ numer: string }>> {
  const u = await wczytajCentralke(p);
  if (!u.wlaczony) return { ok: false, blad: WYLACZONA };
  const z0 = await zapytanieInstalatora(p, o.instalatorId, o.numer);
  if (!z0) return { ok: false, blad: "Nie znaleziono zapytania." };
  const PO = "Numer pośredniczący jest dostępny po przyjęciu zapytania.";
  const b0 = sprawdzZapytanie(z0, PO);
  if (b0) return { ok: false, blad: b0 };
  return p.$transaction(async (tx) => {
    await zablokuj(tx, z0.id);
    const z = await tx.zapytanie.findUnique({ where: { id: z0.id }, select: { id: true, status: true, zanonimizowano: true, instalatorId: true } });
    if (!z || z.instalatorId !== o.instalatorId) return { ok: false, blad: "Nie znaleziono zapytania." } as const;
    const b = sprawdzZapytanie(z, PO);
    if (b) return { ok: false, blad: b } as const;
    const ist = await tx.numerPosredniczacy.findUnique({ where: { zapytanieId: z.id } });
    if (ist && !ist.zwolniono) return { ok: true, numer: ist.numer } as const;
    const { numer } = await o.operator.przydzielNumer(z.id);
    await tx.numerPosredniczacy.upsert({
      where: { zapytanieId: z.id },
      update: { numer, operator: o.operator.nazwa, przydzielono: new Date(), zwolniono: null, demo: o.operator.atrapa },
      create: { zapytanieId: z.id, numer, operator: o.operator.nazwa, demo: o.operator.atrapa },
    });
    await audyt(tx, "centralka.numer", z.id, { kto: o.kto, operator: o.operator.nazwa });
    return { ok: true, numer } as const;
  }, OPCJE_TX);
}

export type WynikZdarzenia = { ok: true; zmiana: boolean; polaczenieId: string | null } | { ok: false; kod: 404 | 409; blad: string };

/**
 * Obsługa zdarzenia od operatora (webhook albo symulacja atrapy). Idempotentne: powtórzone zdarzenie nic nie zmienia.
 * Zdarzenie z numerem pośredniczącym i nieznanym id tworzy wpis połączenia przychodzącego.
 */
export async function obsluzZdarzenie(p: PrismaClient, e: ZdarzenieOperatora, operator: OperatorVoip): Promise<WynikZdarzenia> {
  return p.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`polaczenie:${e.idPolaczenia}`}))`;
    let pol = await tx.polaczenieTelefoniczne.findUnique({ where: { zewnetrzneId: e.idPolaczenia } });
    if (!pol && e.numerPosredniczacy) {
      const np = await tx.numerPosredniczacy.findFirst({ where: { numer: e.numerPosredniczacy, zwolniono: null }, include: { zapytanie: { select: { id: true, instalatorId: true, status: true, zanonimizowano: true } } } });
      if (!np?.zapytanie.instalatorId) return { ok: false, kod: 404, blad: "Nieznany numer pośredniczący." } as const;
      // Zapytanie zamknięte albo zanonimizowane: nie zapisujemy nowych połączeń (potwierdzenie bez zmian, operator nie ponawia).
      if (ZAMKNIETE.has(np.zapytanie.status) || np.zapytanie.zanonimizowano) return { ok: true, zmiana: false, polaczenieId: null } as const;
      pol = await tx.polaczenieTelefoniczne.create({
        data: { zapytanieId: np.zapytanie.id, instalatorId: np.zapytanie.instalatorId, kierunek: "przez_numer", operator: operator.nazwa, zewnetrzneId: e.idPolaczenia, rozpoczeto: e.kiedy, kto: "centralka", demo: operator.atrapa },
      });
    }
    if (!pol) return { ok: false, kod: 404, blad: "Nieznane połączenie." } as const;
    const zap = await tx.zapytanie.findUnique({ where: { id: pol.zapytanieId }, select: { status: true, zanonimizowano: true } });
    if (!zap || zap.zanonimizowano || ZAMKNIETE.has(zap.status)) return { ok: true, zmiana: false, polaczenieId: pol.id } as const;
    const stan: StanPolaczenia = { status: pol.status, odebrane: pol.odebrane, odebrano: pol.odebrano, zakonczono: pol.zakonczono, czasSekund: pol.czasSekund };
    const nowy = zastosujZdarzenie(stan, e);
    if (!nowy) return { ok: true, zmiana: false, polaczenieId: pol.id } as const;
    await tx.polaczenieTelefoniczne.update({ where: { id: pol.id }, data: nowy });
    await audyt(tx, "centralka.status", pol.zapytanieId, { kto: `operator:${operator.nazwa}`, polaczenieId: pol.id, przed: pol.status, po: nowy.status, odebrane: nowy.odebrane, czasSekund: nowy.czasSekund });
    if (nowy.odebrane && !pol.odebrane) {
      // Pierwszy kontakt (15a): tylko odebrane połączenie wykonane przez instalatora z panelu – nie telefon klienta na numer pośredniczący.
      if (pol.kierunek === "z_panelu") await tx.zapytanie.updateMany({ where: { id: pol.zapytanieId, pierwszyKontakt: null }, data: { pierwszyKontakt: nowy.odebrano ?? e.kiedy } });
      // Pierwsza rozmowa z klientem: „Przyjęte” → „Kontakt z klientem” (status pracy instalatora, bez opłat).
      const n = await tx.zapytanie.updateMany({ where: { id: pol.zapytanieId, status: "PRZYJETE" }, data: { status: "KONTAKT" } });
      if (n.count) await audyt(tx, "zapytanie.status", pol.zapytanieId, { kto: "centralka", przed: "PRZYJETE", po: "KONTAKT", powod: "odebrane połączenie przez centralkę" });
    }
    return { ok: true, zmiana: true, polaczenieId: pol.id } as const;
  }, { maxWait: 10_000, timeout: 10_000 });
}
