import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { mozeOplacic } from "@/lib/zapytania/przejscia";
import { statusPoWplacie, wpisHistorii, type StatusZamowieniaKlienta, type WpisHistorii } from "./reguly";

/**
 * Księga płatności klienta (etap 15). Bez „server-only” – testy używają własnego klienta.
 * - każda wpłata i zwrot to nowy, niezmienialny wpis WpisSprzedazy (UPDATE/DELETE blokuje trigger),
 * - saldo zamówienia = suma kwot wpisów,
 * - operacje w transakcji z blokadą wiersza zamówienia (SELECT … FOR UPDATE) – równoległe powiadomienia,
 *   zwroty i zmiany konfiguracji się serializują,
 * - klucz idempotencji: ponowione powiadomienie operatora albo podwójne kliknięcie zwraca istniejący wpis.
 */
type Tx = Prisma.TransactionClient;

export class BladSprzedazy extends Error {
  constructor(public kod: "BRAK_ZATWIERDZENIA" | "ANULOWANA" | "ZLA_KWOTA" | "KONFLIKT" | "NIE_ZNALEZIONO", komunikat: string) {
    super(komunikat);
    this.name = "BladSprzedazy";
  }
}

export const kluczWplaty = (platnoscId: string) => `wplata:${platnoscId}`;
export const kluczZwrotu = (klucz: string) => `zwrot:${klucz}`;
export const OPCJE_TX = { maxWait: 20_000, timeout: 20_000 } as const;

export async function zablokujZamowienie(tx: Tx, zamowienieId: string) {
  const r = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "ZamowienieKlienta" WHERE id = ${zamowienieId} FOR UPDATE`;
  if (!r.length) throw new BladSprzedazy("NIE_ZNALEZIONO", "Nie znaleziono zamówienia.");
}

export async function saldoZamowienia(tx: Tx | PrismaClient, zamowienieId: string): Promise<number> {
  const [r] = await tx.$queryRaw<{ s: bigint }[]>`SELECT COALESCE(SUM("kwotaGrosze"), 0)::bigint AS s FROM "WpisSprzedazy" WHERE "zamowienieId" = ${zamowienieId}`;
  return Number(r?.s ?? 0);
}

async function dopiszHistorie(tx: Tx, zamowienieId: string, h: WpisHistorii) {
  const z = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: zamowienieId }, select: { historia: true } });
  const historia = [...((Array.isArray(z.historia) ? z.historia : []) as unknown[]), h];
  await tx.zamowienieKlienta.update({ where: { id: zamowienieId }, data: { status: h.status, historia: historia as Prisma.InputJsonValue } });
}

export interface WynikWplaty {
  nowy: boolean;
  saldoGrosze: number;
  przed: StatusZamowieniaKlienta;
  po: StatusZamowieniaKlienta;
  zamowienieId: string;
}

/**
 * Zaksięgowanie wpłaty po powiadomieniu operatora. Twarda blokada sekcji 11: konfiguracja zapytania musi być
 * zatwierdzona w chwili księgowania (zmiana konfiguracji anuluje oczekujące płatności). kwotaGrosze z powiadomienia
 * musi zgadzać się z płatnością.
 */
export async function zaksiegujWplate(tx: Tx, o: { platnoscId: string; kwotaGrosze: number; kto: string; zewnetrzneId?: string | null; teraz?: Date }): Promise<WynikWplaty> {
  const p0 = await tx.platnoscKlienta.findUnique({ where: { id: o.platnoscId } });
  if (!p0) throw new BladSprzedazy("NIE_ZNALEZIONO", "Nie znaleziono płatności.");
  await zablokujZamowienie(tx, p0.zamowienieId);
  const p = await tx.platnoscKlienta.findUniqueOrThrow({ where: { id: o.platnoscId } });
  if (p.kwotaGrosze !== o.kwotaGrosze) throw new BladSprzedazy("ZLA_KWOTA", "Kwota w powiadomieniu nie zgadza się z płatnością.");
  const zam = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: p.zamowienieId }, include: { zapytanie: { select: { konfiguracjaStatus: true } } } });
  const byl = await tx.wpisSprzedazy.findUnique({ where: { kluczIdempotencji: kluczWplaty(p.id) } });
  if (byl) {
    // Idempotencja: ponowione powiadomienie – nic nie dopisujemy.
    const s = await saldoZamowienia(tx, zam.id);
    return { nowy: false, saldoGrosze: s, przed: zam.status, po: zam.status, zamowienieId: zam.id };
  }
  if (p.status !== "OCZEKUJE") throw new BladSprzedazy("ANULOWANA", "Płatność nie oczekuje na opłacenie (anulowana).");
  if (!mozeOplacic(zam.zapytanie.konfiguracjaStatus)) throw new BladSprzedazy("BRAK_ZATWIERDZENIA", "Konfiguracja nie jest zatwierdzona przez instalatora – płatność odrzucona.");
  if (zam.status !== "OCZEKUJE_NA_PLATNOSC" && zam.status !== "ZALICZKA_OPLACONA") throw new BladSprzedazy("KONFLIKT", "Zamówienie nie oczekuje na płatność.");
  const teraz = o.teraz ?? new Date();
  await tx.platnoscKlienta.update({ where: { id: p.id }, data: { status: "OPLACONA", oplacono: teraz, ...(o.zewnetrzneId ? { zewnetrzneId: o.zewnetrzneId } : {}) } });
  await tx.wpisSprzedazy.create({
    data: {
      zamowienieId: zam.id, rodzaj: "WPLATA", kwotaGrosze: p.kwotaGrosze, kluczIdempotencji: kluczWplaty(p.id), platnoscId: p.id, kto: o.kto,
      opis: `${p.rodzaj === "ZALICZKA" ? "Zaliczka" : p.rodzaj === "DOPLATA" ? "Dopłata" : "Płatność"} (${p.testowa ? "tryb testowy – atrapa" : p.operator})`, demo: p.testowa || zam.demo,
    },
  });
  const saldo = await saldoZamowienia(tx, zam.id);
  const po = statusPoWplacie(zam.status, saldo, zam.kwotaBruttoGrosze);
  if (po !== zam.status) await dopiszHistorie(tx, zam.id, wpisHistorii(po, o.kto, `wpłata ${p.kwotaGrosze} gr`, teraz));
  return { nowy: true, saldoGrosze: saldo, przed: zam.status, po, zamowienieId: zam.id };
}

/** Anulowanie oczekującej płatności (klient, zmiana konfiguracji, powiadomienie operatora). */
export async function anulujPlatnoscKlienta(tx: Tx, platnoscId: string): Promise<boolean> {
  const p = await tx.platnoscKlienta.findUnique({ where: { id: platnoscId } });
  if (!p) return false;
  await zablokujZamowienie(tx, p.zamowienieId);
  const n = await tx.platnoscKlienta.updateMany({ where: { id: platnoscId, status: "OCZEKUJE" }, data: { status: "ANULOWANA" } });
  return n.count > 0;
}

/**
 * Zwrot wpłat (odstąpienie, reklamacja, anulowanie). Kwota ≤ saldo; klucz z formularza chroni przed podwójnym zwrotem.
 * Atrapa operatora: zwrot jest tylko zapisem w księdze (prawdziwy przelew zwrotny – po wyborze operatora).
 */
export async function zaksiegujZwrot(tx: Tx, o: { zamowienieId: string; kwotaGrosze: number; klucz: string; uzasadnienie: string; kto: string }) {
  if (!Number.isSafeInteger(o.kwotaGrosze) || o.kwotaGrosze <= 0) throw new BladSprzedazy("ZLA_KWOTA", "Kwota zwrotu musi być dodatnią liczbą groszy.");
  if (o.uzasadnienie.trim().length < 5) throw new BladSprzedazy("ZLA_KWOTA", "Zwrot wymaga uzasadnienia (min. 5 znaków).");
  if (!o.klucz || o.klucz.length > 100) throw new BladSprzedazy("ZLA_KWOTA", "Brak klucza operacji – odśwież stronę.");
  await zablokujZamowienie(tx, o.zamowienieId);
  const klucz = kluczZwrotu(o.klucz);
  const byl = await tx.wpisSprzedazy.findUnique({ where: { kluczIdempotencji: klucz } });
  if (byl) {
    if (byl.zamowienieId !== o.zamowienieId || byl.kwotaGrosze !== -o.kwotaGrosze) throw new BladSprzedazy("KONFLIKT", "Ta operacja została już zapisana z innymi danymi.");
    return { wpis: byl, nowy: false as const, saldoGrosze: await saldoZamowienia(tx, o.zamowienieId) };
  }
  const saldo = await saldoZamowienia(tx, o.zamowienieId);
  if (o.kwotaGrosze > saldo) throw new BladSprzedazy("ZLA_KWOTA", "Kwota zwrotu przekracza wpłaty klienta.");
  const zam = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: o.zamowienieId }, select: { demo: true } });
  const wpis = await tx.wpisSprzedazy.create({
    data: { zamowienieId: o.zamowienieId, rodzaj: "ZWROT", kwotaGrosze: -o.kwotaGrosze, kluczIdempotencji: klucz, kto: o.kto, opis: `Zwrot: ${o.uzasadnienie.trim().slice(0, 300)}`, demo: zam.demo },
  });
  return { wpis, nowy: true as const, saldoGrosze: saldo - o.kwotaGrosze };
}
