import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { RodzajWpisuPortfela } from "@/generated/prisma/enums";

/**
 * Księga portfela instalatora (15i). Bez „server-only”, żeby testy mogły użyć własnego klienta bazy.
 * Zasady:
 * - każda operacja to nowy, niezmienialny wpis (UPDATE/DELETE blokuje trigger w bazie),
 * - saldo = suma kwot wpisów,
 * - zapis w transakcji z blokadą doradczą na instalatora (równoległe obciążenia nie „przeskoczą” salda),
 * - klucz idempotencji: powtórzenie tej samej operacji zwraca istniejący wpis zamiast tworzyć nowy.
 */

type Tx = Prisma.TransactionClient;

export class BladPortfela extends Error {
  constructor(public kod: "BRAK_SRODKOW" | "KONFLIKT_KLUCZA" | "ZLA_KWOTA", komunikat: string) {
    super(komunikat);
    this.name = "BladPortfela";
  }
}

export interface NowyWpis {
  instalatorId: string;
  rodzaj: RodzajWpisuPortfela;
  kwotaGrosze: number;
  kluczIdempotencji: string;
  kto: string;
  opis?: string | null;
  uzasadnienie?: string | null;
  zapytanieId?: string | null;
  zgloszenieId?: string | null;
  platnoscId?: string | null;
  /** false = obciążenie nie może zejść poniżej zera. */
  pozwolUjemne?: boolean;
  demo?: boolean;
}

export const kluczOplaty = (zapytanieId: string, instalatorId: string) => `oplata:${zapytanieId}:${instalatorId}`;
export const kluczZwrotu = (zapytanieId: string, instalatorId: string) => `zwrot:${zapytanieId}:${instalatorId}`;
export const kluczDoladowania = (platnoscId: string) => `doladowanie:${platnoscId}`;

/** Opcje transakcji: równoległe obciążenia czekają na blokadę, więc dłuższe limity niż domyślne 2/5 s. */
export const OPCJE_TX = { maxWait: 20_000, timeout: 20_000 } as const;

/** Blokada doradcza na czas transakcji – serializuje operacje jednego portfela. */
export async function zablokujPortfel(tx: Tx, instalatorId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`portfel:${instalatorId}`}))`;
}

export async function saldo(tx: Tx | PrismaClient, instalatorId: string): Promise<number> {
  const a = await tx.wpisPortfela.aggregate({ where: { instalatorId }, _sum: { kwotaGrosze: true } });
  return a._sum.kwotaGrosze ?? 0;
}

export async function salda(tx: Tx | PrismaClient): Promise<Map<string, number>> {
  const g = await tx.wpisPortfela.groupBy({ by: ["instalatorId"], _sum: { kwotaGrosze: true } });
  return new Map(g.map((x) => [x.instalatorId, x._sum.kwotaGrosze ?? 0]));
}

/**
 * Zapis wpisu. Wymaga transakcji (tx) – blokada portfela trwa do jej końca.
 * Zwraca { nowy: false } gdy wpis o tym kluczu już istnieje (idempotencja).
 */
export async function zapiszWpis(tx: Tx, w: NowyWpis) {
  if (!Number.isSafeInteger(w.kwotaGrosze) || w.kwotaGrosze === 0) throw new BladPortfela("ZLA_KWOTA", "Kwota operacji musi być niezerową liczbą groszy.");
  await zablokujPortfel(tx, w.instalatorId);
  const byl = await tx.wpisPortfela.findUnique({ where: { kluczIdempotencji: w.kluczIdempotencji } });
  if (byl) {
    if (byl.instalatorId !== w.instalatorId || byl.rodzaj !== w.rodzaj || byl.kwotaGrosze !== w.kwotaGrosze) {
      throw new BladPortfela("KONFLIKT_KLUCZA", "Ta operacja została już zapisana z innymi danymi.");
    }
    return { wpis: byl, nowy: false as const };
  }
  const przed = await saldo(tx, w.instalatorId);
  const po = przed + w.kwotaGrosze;
  if (w.kwotaGrosze < 0 && !w.pozwolUjemne && po < 0) {
    throw new BladPortfela("BRAK_SRODKOW", "Brak wystarczających środków w portfelu.");
  }
  const wpis = await tx.wpisPortfela.create({
    data: {
      instalatorId: w.instalatorId, rodzaj: w.rodzaj, kwotaGrosze: w.kwotaGrosze, saldoPoGrosze: po, kluczIdempotencji: w.kluczIdempotencji,
      kto: w.kto, opis: w.opis ?? null, uzasadnienie: w.uzasadnienie ?? null, zapytanieId: w.zapytanieId ?? null,
      zgloszenieId: w.zgloszenieId ?? null, platnoscId: w.platnoscId ?? null, demo: w.demo ?? false,
    },
  });
  return { wpis, nowy: true as const };
}

/** Opłata za przyjęte zapytanie. cenaGrosze = null → rozliczenia wyłączone, nic nie pobieramy. */
export async function pobierzOplate(tx: Tx, o: { zapytanieId: string; numer: string; instalatorId: string; cenaGrosze: number | null; blokadaUjemnegoSalda: boolean; kto: string }) {
  if (o.cenaGrosze == null) return null;
  return zapiszWpis(tx, {
    instalatorId: o.instalatorId, rodzaj: "OPLATA_ZAPYTANIE", kwotaGrosze: -o.cenaGrosze, kluczIdempotencji: kluczOplaty(o.zapytanieId, o.instalatorId),
    kto: o.kto, zapytanieId: o.zapytanieId, opis: `Opłata za przyjęte zapytanie ${o.numer}`, pozwolUjemne: !o.blokadaUjemnegoSalda,
  });
}

/**
 * Zwrot za uznane zgłoszenie niepoprawnego zapytania: oddaje dokładnie kwotę pobranej opłaty.
 * Brak opłaty (np. rozliczenia były wyłączone) → nic nie zwracamy (null).
 */
export async function zwrocOplate(tx: Tx, o: { zapytanieId: string; numer: string; instalatorId: string; zgloszenieId: string; kto: string }) {
  await zablokujPortfel(tx, o.instalatorId);
  const oplata = await tx.wpisPortfela.findUnique({ where: { kluczIdempotencji: kluczOplaty(o.zapytanieId, o.instalatorId) } });
  if (!oplata) return null;
  return zapiszWpis(tx, {
    instalatorId: o.instalatorId, rodzaj: "ZWROT_ZAPYTANIE", kwotaGrosze: -oplata.kwotaGrosze, kluczIdempotencji: kluczZwrotu(o.zapytanieId, o.instalatorId),
    kto: o.kto, zapytanieId: o.zapytanieId, zgloszenieId: o.zgloszenieId, opis: `Zwrot za uznane zgłoszenie zapytania ${o.numer}`,
  });
}

/** Korekta nadzoru: wymaga uzasadnienia; klucz z formularza chroni przed podwójnym wysłaniem. */
export async function korekta(tx: Tx, o: { instalatorId: string; kwotaGrosze: number; uzasadnienie: string; kto: string; klucz: string; pozwolUjemne?: boolean }) {
  if (o.uzasadnienie.trim().length < 5) throw new BladPortfela("ZLA_KWOTA", "Korekta wymaga uzasadnienia (min. 5 znaków).");
  return zapiszWpis(tx, {
    instalatorId: o.instalatorId, rodzaj: "KOREKTA", kwotaGrosze: o.kwotaGrosze, kluczIdempotencji: `korekta:${o.klucz}`,
    kto: o.kto, uzasadnienie: o.uzasadnienie.trim(), opis: "Korekta nadzoru", pozwolUjemne: o.pozwolUjemne,
  });
}

/**
 * Potwierdzenie płatności doładowania: płatność → OPLACONA i wpis DOLADOWANIE w jednej transakcji.
 * Powtórne potwierdzenie (np. podwójne kliknięcie, ponowione powiadomienie operatora) nie dubluje środków.
 */
export async function zaksiegujDoladowanie(tx: Tx, platnoscId: string, kto: string) {
  const p = await tx.platnoscPortfela.findUniqueOrThrow({ where: { id: platnoscId } });
  await zablokujPortfel(tx, p.instalatorId);
  const teraz = await tx.platnoscPortfela.findUniqueOrThrow({ where: { id: platnoscId } });
  if (teraz.status === "ANULOWANA") throw new BladPortfela("KONFLIKT_KLUCZA", "Płatność została anulowana.");
  if (teraz.status === "OCZEKUJE") await tx.platnoscPortfela.update({ where: { id: platnoscId }, data: { status: "OPLACONA", oplacono: new Date() } });
  return zapiszWpis(tx, {
    instalatorId: p.instalatorId, rodzaj: "DOLADOWANIE", kwotaGrosze: p.kwotaGrosze, kluczIdempotencji: kluczDoladowania(p.id),
    kto, platnoscId: p.id, opis: `Doładowanie portfela (${p.testowa ? "płatność testowa – atrapa" : p.operator})`,
  });
}
