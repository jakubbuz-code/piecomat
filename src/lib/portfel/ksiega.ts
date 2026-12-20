import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { RodzajWpisuPortfela } from "@/generated/prisma/enums";
import { trybDemo } from "./tryb";

/**
 * Księga portfela instalatora (15i). Bez „server-only”, żeby testy mogły użyć własnego klienta bazy.
 * Zasady:
 * - każda operacja to nowy, niezmienialny wpis (UPDATE/DELETE blokuje trigger w bazie),
 * - saldo = suma kwot wpisów (BIGINT – suma wielu operacji nie mieści się w INTEGER),
 * - pule: wpisy demo (płatności testowe, instancja pokazowa) i rzeczywiste. Poza DEMO_MODE saldo liczy tylko
 *   wpisy rzeczywiste, więc środki testowe nie pokrywają opłat za zapytania. Wpis demo liczy się w puli „wszystko”.
 * - zapis w transakcji z blokadą doradczą na instalatora (równoległe obciążenia nie „przeskoczą” salda),
 * - klucz idempotencji: powtórzenie tej samej operacji zwraca istniejący wpis zamiast tworzyć nowy.
 */

type Tx = Prisma.TransactionClient;

export class BladPortfela extends Error {
  constructor(public kod: "BRAK_SRODKOW" | "KONFLIKT_KLUCZA" | "ZLA_KWOTA" | "NIEDOSTEPNE", komunikat: string) {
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

/**
 * Saldo portfela w groszach (BigInt). zDemo = true → wszystkie wpisy (także demo); false → tylko rzeczywiste.
 * Domyślnie według trybu: w DEMO_MODE wszystkie, poza nim tylko rzeczywiste.
 */
export async function saldo(tx: Tx | PrismaClient, instalatorId: string, zDemo = trybDemo()): Promise<bigint> {
  const [r] = await tx.$queryRaw<{ s: bigint }[]>`SELECT COALESCE(SUM("kwotaGrosze"), 0)::bigint AS s FROM "WpisPortfela" WHERE "instalatorId" = ${instalatorId} AND (${zDemo} OR NOT "demo")`;
  return BigInt(r?.s ?? 0);
}

export async function salda(tx: Tx | PrismaClient, zDemo = trybDemo()): Promise<Map<string, bigint>> {
  const r = await tx.$queryRaw<{ id: string; s: bigint }[]>`SELECT "instalatorId" AS id, COALESCE(SUM("kwotaGrosze"), 0)::bigint AS s FROM "WpisPortfela" WHERE (${zDemo} OR NOT "demo") GROUP BY "instalatorId"`;
  return new Map(r.map((x) => [x.id, BigInt(x.s)]));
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
  // Pula wpisu: wpis demo liczy się do sumy wszystkich wpisów, rzeczywisty – tylko do rzeczywistych.
  const przed = await saldo(tx, w.instalatorId, w.demo ?? false);
  const po = przed + BigInt(w.kwotaGrosze);
  if (w.kwotaGrosze < 0 && !w.pozwolUjemne && po < 0n) {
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

/**
 * Opłata za umówione spotkanie (do 19.12.2026: za przyjęte zapytanie). cenaGrosze = null → rozliczenia wyłączone, nic nie pobieramy.
 * demo = tryb pokazowy (DEMO_MODE): opłata demo może być pokryta środkami demo; rzeczywista – tylko rzeczywistymi.
 */
export async function pobierzOplate(tx: Tx, o: { zapytanieId: string; numer: string; instalatorId: string; cenaGrosze: number | null; blokadaUjemnegoSalda: boolean; kto: string; demo: boolean }) {
  if (o.cenaGrosze == null) return null;
  return zapiszWpis(tx, {
    instalatorId: o.instalatorId, rodzaj: "OPLATA_ZAPYTANIE", kwotaGrosze: -o.cenaGrosze, kluczIdempotencji: kluczOplaty(o.zapytanieId, o.instalatorId),
    kto: o.kto, zapytanieId: o.zapytanieId, opis: `Opłata za umówione spotkanie – zapytanie ${o.numer}`, pozwolUjemne: !o.blokadaUjemnegoSalda, demo: o.demo,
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
    kto: o.kto, zapytanieId: o.zapytanieId, zgloszenieId: o.zgloszenieId, opis: `Zwrot za uznane zgłoszenie zapytania ${o.numer}`, demo: oplata.demo,
  });
}

/** Korekta nadzoru: wymaga uzasadnienia; klucz z formularza chroni przed podwójnym wysłaniem. */
export async function korekta(tx: Tx, o: { instalatorId: string; kwotaGrosze: number; uzasadnienie: string; kto: string; klucz: string; pozwolUjemne?: boolean; demo: boolean }) {
  if (o.uzasadnienie.trim().length < 5) throw new BladPortfela("ZLA_KWOTA", "Korekta wymaga uzasadnienia (min. 5 znaków).");
  return zapiszWpis(tx, {
    instalatorId: o.instalatorId, rodzaj: "KOREKTA", kwotaGrosze: o.kwotaGrosze, kluczIdempotencji: `korekta:${o.klucz}`,
    kto: o.kto, uzasadnienie: o.uzasadnienie.trim(), opis: "Korekta nadzoru", pozwolUjemne: o.pozwolUjemne, demo: o.demo,
  });
}

/** Warunki doładowania: moduł portfela włączony i dostępny operator płatności (atrapa tylko w trybie testowym). */
export interface WarunkiDoladowania {
  modulWlaczony: boolean;
  atrapaDozwolona: boolean;
}

export function bladDoladowania(w: WarunkiDoladowania, testowa: boolean): string | null {
  if (!w.modulWlaczony) return "Portfel jest wyłączony – doładowanie niedostępne.";
  if (testowa && !w.atrapaDozwolona) return "Doładowanie niedostępne: brak operatora płatności.";
  return null;
}

/**
 * Potwierdzenie płatności doładowania: płatność → OPLACONA i wpis DOLADOWANIE w jednej transakcji, pod blokadą portfela.
 * Zmiana statusu warunkowa (tylko z OCZEKUJE), więc równoległe anulowanie i potwierdzenie się wykluczają.
 * Powtórne potwierdzenie (np. podwójne kliknięcie, ponowione powiadomienie operatora) nie dubluje środków.
 * Wpis z płatności testowej (atrapa) jest oznaczony jako demo – poza DEMO_MODE nie pokrywa opłat.
 */
export async function zaksiegujDoladowanie(tx: Tx, platnoscId: string, kto: string, warunki: WarunkiDoladowania) {
  const p = await tx.platnoscPortfela.findUniqueOrThrow({ where: { id: platnoscId } });
  await zablokujPortfel(tx, p.instalatorId);
  const n = await tx.platnoscPortfela.updateMany({ where: { id: platnoscId, status: "OCZEKUJE" }, data: { status: "OPLACONA", oplacono: new Date() } });
  if (n.count) {
    const blad = bladDoladowania(warunki, p.testowa);
    if (blad) throw new BladPortfela("NIEDOSTEPNE", blad); // wycofuje zmianę statusu (transakcja)
  } else {
    const teraz = await tx.platnoscPortfela.findUniqueOrThrow({ where: { id: platnoscId } });
    if (teraz.status !== "OPLACONA") throw new BladPortfela("KONFLIKT_KLUCZA", "Płatność została anulowana.");
  }
  return zapiszWpis(tx, {
    instalatorId: p.instalatorId, rodzaj: "DOLADOWANIE", kwotaGrosze: p.kwotaGrosze, kluczIdempotencji: kluczDoladowania(p.id),
    kto, platnoscId: p.id, opis: `Doładowanie portfela (${p.testowa ? "płatność testowa – atrapa" : p.operator})`, demo: p.testowa,
  });
}

/** Anulowanie oczekującej płatności – pod tą samą blokadą portfela co potwierdzenie. */
export async function anulujPlatnoscTx(tx: Tx, platnoscId: string, instalatorId: string): Promise<boolean> {
  await zablokujPortfel(tx, instalatorId);
  const n = await tx.platnoscPortfela.updateMany({ where: { id: platnoscId, instalatorId, status: "OCZEKUJE" }, data: { status: "ANULOWANA" } });
  return n.count > 0;
}
