import "server-only";
import { db } from "@/lib/db";
import { BladPortfela, korekta, OPCJE_TX, salda, zaksiegujDoladowanie } from "./ksiega";
import { operatorPlatnosci } from "./platnosci";
import { KLUCZ_FAKTUR, KLUCZ_PORTFELA, MAKS_GROSZE, scalFaktury, scalPortfel, stacNaZapytanie, type UstawieniaFaktur, type UstawieniaPortfela } from "./ustawienia";

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };

export async function wczytajPortfel(): Promise<UstawieniaPortfela> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_PORTFELA } });
  return scalPortfel(k?.wartosc);
}

export async function wczytajFaktury(): Promise<UstawieniaFaktur> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_FAKTUR } });
  return scalFaktury(k?.wartosc);
}

/**
 * Firmy, które nie stać na kolejne płatne zapytanie (blokada ujemnego salda) – pomijane w kolejce przydziału,
 * zapytanie trafia do kolejnej firmy (15i). Gdy rozliczenia wyłączone: pusty zbiór.
 */
export async function firmyBezSrodkow(): Promise<Set<string>> {
  const u = await wczytajPortfel();
  if (!u.wlaczony || !u.blokadaUjemnegoSalda) return new Set();
  const [s, inst] = await Promise.all([salda(db()), db().instalator.findMany({ select: { id: true, cenaZapytaniaGrosze: true } })]);
  return new Set(inst.filter((i) => !stacNaZapytanie(u, i.cenaZapytaniaGrosze, s.get(i.id) ?? 0)).map((i) => i.id));
}

/** Rozpoczęcie doładowania: płatność OCZEKUJE i adres strony operatora (atrapa). */
export async function rozpocznijDoladowanie(instalatorId: string, kwotaGrosze: number, kto: string): Promise<Wynik<{ adres: string }>> {
  if (!Number.isSafeInteger(kwotaGrosze) || kwotaGrosze <= 0 || kwotaGrosze > MAKS_GROSZE) return { ok: false, blad: "Podaj kwotę doładowania większą od zera." };
  const op = operatorPlatnosci();
  const p = await db().platnoscPortfela.create({ data: { instalatorId, kwotaGrosze, operator: op.nazwa, testowa: op.testowy, kto } });
  await db().logAudytu.create({ data: { akcja: "portfel.doladowanie.start", obiekt: "PlatnoscPortfela", obiektId: p.id, zmiany: { kto, instalatorId, kwotaGrosze, operator: op.nazwa } } });
  return { ok: true, adres: op.adresPlatnosci(p.id) };
}

/** Potwierdzenie płatności z atrapy (w przyszłości: powiadomienie operatora). Idempotentne. */
export async function potwierdzPlatnosc(platnoscId: string, instalatorId: string, kto: string): Promise<Wynik<{ nowy: boolean }>> {
  const p = await db().platnoscPortfela.findUnique({ where: { id: platnoscId } });
  if (!p || p.instalatorId !== instalatorId) return { ok: false, blad: "Nie znaleziono płatności." };
  try {
    const w = await db().$transaction(async (tx) => {
      const w = await zaksiegujDoladowanie(tx, platnoscId, kto);
      if (w.nowy) await tx.logAudytu.create({ data: { akcja: "portfel.doladowanie", obiekt: "WpisPortfela", obiektId: w.wpis.id, zmiany: { kto, platnoscId, kwotaGrosze: p.kwotaGrosze } } });
      return w;
    }, OPCJE_TX);
    return { ok: true, nowy: w.nowy };
  } catch (e) {
    if (e instanceof BladPortfela) return { ok: false, blad: e.message };
    throw e;
  }
}

export async function anulujPlatnosc(platnoscId: string, instalatorId: string, kto: string): Promise<Wynik> {
  const n = await db().platnoscPortfela.updateMany({ where: { id: platnoscId, instalatorId, status: "OCZEKUJE" }, data: { status: "ANULOWANA" } });
  if (!n.count) return { ok: false, blad: "Płatności nie można już anulować." };
  await db().logAudytu.create({ data: { akcja: "portfel.doladowanie.anulowane", obiekt: "PlatnoscPortfela", obiektId: platnoscId, zmiany: { kto } } });
  return { ok: true };
}

/** Korekta salda przez nadzór: nowy wpis z uzasadnieniem + LogAudytu (w jednej transakcji). */
export async function korektaNadzoru(o: { instalatorId: string; kwotaGrosze: number; uzasadnienie: string; kto: string; klucz: string }): Promise<Wynik<{ nowy: boolean }>> {
  if (!Number.isSafeInteger(o.kwotaGrosze) || o.kwotaGrosze === 0 || Math.abs(o.kwotaGrosze) > MAKS_GROSZE) return { ok: false, blad: "Podaj kwotę korekty różną od zera (ujemna = obciążenie)." };
  if (o.uzasadnienie.trim().length < 5) return { ok: false, blad: "Wpisz uzasadnienie korekty (min. 5 znaków)." };
  if (!/^[\w-]{8,64}$/.test(o.klucz)) return { ok: false, blad: "Odśwież stronę i spróbuj ponownie." };
  const [inst, u] = await Promise.all([db().instalator.findUnique({ where: { id: o.instalatorId } }), wczytajPortfel()]);
  if (!inst) return { ok: false, blad: "Nie znaleziono firmy." };
  try {
    const w = await db().$transaction(async (tx) => {
      const w = await korekta(tx, { ...o, pozwolUjemne: !u.blokadaUjemnegoSalda });
      if (w.nowy) await tx.logAudytu.create({ data: { akcja: "portfel.korekta", obiekt: "WpisPortfela", obiektId: w.wpis.id, zmiany: { kto: o.kto, instalatorId: o.instalatorId, kwotaGrosze: o.kwotaGrosze, uzasadnienie: o.uzasadnienie.trim(), saldoPoGrosze: w.wpis.saldoPoGrosze } } });
      return w;
    }, OPCJE_TX);
    return { ok: true, nowy: w.nowy };
  } catch (e) {
    if (e instanceof BladPortfela) return { ok: false, blad: e.kod === "BRAK_SRODKOW" ? "Korekta obniżyłaby saldo poniżej zera (włączona blokada ujemnego salda)." : e.message };
    throw e;
  }
}
