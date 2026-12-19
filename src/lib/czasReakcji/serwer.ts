import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { kolejkaZBazy } from "@/lib/przydzialy/serwer";
import { dostarczZapytanie, type Zaleznosci } from "@/lib/leady/przyjmij";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import { domyslneUstawieniaCzasu, terminPrzyjecia, type UstawieniaCzasuReakcji } from "./termin";
import { wybierzNastepnego } from "./kolejnosc";

export const KLUCZ_USTAWIEN = "czasReakcji.ustawienia";

export async function wczytajUstawienia(): Promise<UstawieniaCzasuReakcji> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN } });
  return { ...domyslneUstawieniaCzasu, ...((k?.wartosc ?? {}) as Partial<UstawieniaCzasuReakcji>) };
}

/** Start odliczania: nowy przydział z terminem (albo bez terminu, gdy moduł wyłączony). */
export async function rozpocznijPrzydzial(zapytanieId: string, instalatorId: string, teraz: Date) {
  const u = await wczytajUstawienia();
  const termin = u.wlaczony ? terminPrzyjecia(teraz, u) : null;
  const aktywny = await db().przydzialZapytania.findFirst({ where: { zapytanieId, instalatorId, wynik: "AKTYWNY" } });
  if (aktywny) return; // np. ponowne dostarczenie po kodzie SMS
  await db().$transaction([
    db().przydzialZapytania.create({ data: { zapytanieId, instalatorId, przydzielono: teraz, termin } }),
    db().zapytanie.update({ where: { id: zapytanieId }, data: { terminPrzyjecia: termin } }),
  ]);
}

/** Zamknięcie aktywnego przydziału (przyjęcie, odrzucenie, wygaśnięcie). */
export function zakonczPrzydzial(tx: Prisma.TransactionClient, zapytanieId: string, wynik: "PRZYJETY" | "ODRZUCONY" | "WYGASLY" | "COFNIETY", kiedy = new Date()) {
  return tx.przydzialZapytania.updateMany({ where: { zapytanieId, wynik: "AKTYWNY" }, data: { wynik, zakonczono: kiedy } });
}

/**
 * Przekazanie zapytania dalej po wygaśnięciu albo odrzuceniu: kolejny instalator z regionu (wg kolejności przydziałów),
 * a po wyczerpaniu kandydatów lub limitu przekazań – kolejka ręczna nadzoru. Klient nie widzi przekazania.
 */
export async function przekazDalej(zapytanieId: string, powod: "WYGASLY" | "ODRZUCONY", zal: Zaleznosci, kto = "system"): Promise<{ nowy: string | null }> {
  const teraz = (zal.teraz ?? (() => new Date()))();
  const u = await wczytajUstawienia();
  const zp = await db().zapytanie.findUniqueOrThrow({ where: { id: zapytanieId } });
  const kolejka = await kolejkaZBazy(zp.wojewodztwo, zp.powiat, zp.kategoria);
  const nowy = await db().$transaction(async (tx) => {
    const z = await tx.zapytanie.findUniqueOrThrow({ where: { id: zapytanieId }, include: { przydzialy: true } });
    const poprzedni = [...new Set(z.przydzialy.map((p) => p.instalatorId))];
    await zakonczPrzydzial(tx, zapytanieId, powod, teraz);
    // Niedokończone wysyłki do poprzedniej firmy nie mogą już do niej trafić.
    if (z.instalatorId) {
      await tx.dostarczenie.updateMany({
        where: { zapytanieId, cel: z.instalatorId, status: { in: ["W_KOLEJCE", "PONAWIANE"] } },
        data: { status: "BLAD", odpowiedz: "anulowano: zapytanie przekazane dalej", nastepnaProba: null },
      });
    }
    const kandydat = wybierzNastepnego(kolejka, poprzedni, Math.max(0, poprzedni.length - 1), u.maksPrzekazan);
    await tx.zapytanie.update({
      where: { id: zapytanieId },
      data: { instalatorId: kandydat, status: kandydat ? "PRZYDZIELONE" : "DO_RECZNEGO_PRZYDZIALU", terminPrzyjecia: null, przyjeto: null },
    });
    await tx.logAudytu.create({ data: { akcja: "zapytanie.przekazanie", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto, powod, od: z.instalatorId, do: kandydat ?? "kolejka ręczna" } } });
    return kandydat;
  });
  const zapisane = await magazynPrisma().pobierzZapytanie(zapytanieId);
  if (zapisane) await dostarczZapytanie(zapisane, zal, { bezCrm: true });
  return { nowy };
}

/** Uruchamiane z crona: wygasza przydziały po terminie i przekazuje zapytania dalej. */
export async function sprawdzTerminy(zal: Zaleznosci, limit = 50) {
  const teraz = (zal.teraz ?? (() => new Date()))();
  const po = await db().przydzialZapytania.findMany({ where: { wynik: "AKTYWNY", termin: { lte: teraz } }, take: limit, orderBy: { termin: "asc" } });
  const wyniki = [];
  for (const p of po) wyniki.push({ zapytanieId: p.zapytanieId, ...(await przekazDalej(p.zapytanieId, "WYGASLY", zal)) });
  return wyniki;
}

/** Ręczny przydział przez nadzór (kolejka ręczna albo zmiana firmy). Wysyłka tylko do nowej firmy. */
export async function przydzielRecznie(numer: string, instalatorId: string, kto: string, zal: Zaleznosci): Promise<{ ok: true } | { ok: false; blad: string }> {
  const z = await db().zapytanie.findUnique({ where: { numer } });
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (z.status !== "DO_RECZNEGO_PRZYDZIALU" && z.status !== "PRZYDZIELONE") return { ok: false, blad: "Zapytanie jest już w obsłudze albo zamknięte – zmiana firmy niemożliwa." };
  if (z.instalatorId === instalatorId) return { ok: false, blad: "Zapytanie jest już u tej firmy." };
  const inst = await db().instalator.findUnique({ where: { id: instalatorId } });
  if (!inst || !inst.aktywny || inst.wstrzymany) return { ok: false, blad: "Firma jest nieaktywna albo wstrzymana." };
  await db().$transaction(async (tx) => {
    await zakonczPrzydzial(tx, z.id, "COFNIETY");
    if (z.instalatorId) {
      await tx.dostarczenie.updateMany({ where: { zapytanieId: z.id, cel: z.instalatorId, status: { in: ["W_KOLEJCE", "PONAWIANE"] } }, data: { status: "BLAD", odpowiedz: "anulowano: zmiana przydziału", nastepnaProba: null } });
    }
    await tx.zapytanie.update({ where: { id: z.id }, data: { instalatorId, status: "PRZYDZIELONE", terminPrzyjecia: null } });
    await tx.logAudytu.create({ data: { akcja: "zapytanie.przydzial.reczny", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto, od: z.instalatorId ?? "kolejka ręczna", do: instalatorId } } });
  });
  const zapisane = await magazynPrisma().pobierzZapytanie(z.id);
  if (zapisane) await dostarczZapytanie(zapisane, zal, { bezCrm: true });
  return { ok: true };
}
