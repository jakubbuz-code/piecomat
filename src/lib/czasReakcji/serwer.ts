import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { kolejkaZBazy } from "@/lib/przydzialy/serwer";
import { dostarczZapytanie, type Zaleznosci } from "@/lib/leady/przyjmij";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import { domyslneUstawieniaCzasu, terminPrzyjecia, type UstawieniaCzasuReakcji } from "./termin";
import { wybierzNastepnego } from "./kolejnosc";
import { wczytajCentralke, wczytajPomostowe } from "@/lib/centralka/baza";
import { numerPiecomatu } from "@/lib/centralka/operator";
import { terminSpotkania, trescSmsPrzydzialu } from "@/lib/centralka/pomostowe";
import { nagrywajPolaczenie } from "@/lib/centralka/ustawienia";
import { smsMock, type DostawcaSms } from "@/lib/antyspam/sms";

export const KLUCZ_USTAWIEN = "czasReakcji.ustawienia";

export async function wczytajUstawienia(): Promise<UstawieniaCzasuReakcji> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN } });
  return { ...domyslneUstawieniaCzasu, ...((k?.wartosc ?? {}) as Partial<UstawieniaCzasuReakcji>) };
}

/**
 * Start odliczania: nowy przydział z terminem (albo bez terminu, gdy moduł wyłączony).
 * Połączenia pomostowe włączone: termin na umówienie spotkania (domyślnie 48 h zegarowo od przydziału) zamiast terminu
 * przyjęcia oraz SMS do klienta „zadzwoni do Ciebie firma X z numeru Piecomatu”.
 */
export async function rozpocznijPrzydzial(zapytanieId: string, instalatorId: string, teraz: Date, sms: DostawcaSms = smsMock) {
  const [u, pom] = await Promise.all([wczytajUstawienia(), wczytajPomostowe(db())]);
  const termin = pom.wlaczony ? terminSpotkania(teraz, pom) : u.wlaczony ? terminPrzyjecia(teraz, u) : null;
  const aktywny = await db().przydzialZapytania.findFirst({ where: { zapytanieId, instalatorId, wynik: "AKTYWNY" } });
  if (aktywny) return; // np. ponowne dostarczenie po kodzie SMS
  await db().$transaction([
    db().przydzialZapytania.create({ data: { zapytanieId, instalatorId, przydzielono: teraz, termin } }),
    db().zapytanie.update({ where: { id: zapytanieId }, data: { terminPrzyjecia: termin } }),
  ]);
  if (pom.wlaczony) await smsPrzydzialu(zapytanieId, instalatorId, sms);
}

/** SMS do klienta o firmie, która zadzwoni. Błąd bramki nie przerywa przydziału (zapis w logu audytu bez numeru telefonu). */
async function smsPrzydzialu(zapytanieId: string, instalatorId: string, sms: DostawcaSms) {
  const [z, inst, c] = await Promise.all([
    db().zapytanie.findUnique({ where: { id: zapytanieId }, select: { telefon: true, zanonimizowano: true } }),
    db().instalator.findUnique({ where: { id: instalatorId }, select: { nazwa: true } }),
    wczytajCentralke(db()),
  ]);
  if (!z || z.zanonimizowano || !inst || !/^\d{9}$/.test(z.telefon)) return;
  let wynik = "wysłano (bramka SMS – atrapa)";
  try {
    await sms.wyslij(`+48${z.telefon}`, trescSmsPrzydzialu(inst.nazwa, numerPiecomatu(), nagrywajPolaczenie(c)));
  } catch (e) {
    wynik = `błąd bramki SMS: ${e instanceof Error ? e.message.slice(0, 200) : "nieznany"}`;
  }
  await db().logAudytu.create({ data: { akcja: "pomostowe.sms", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "system", instalatorId, firma: inst.nazwa, wynik } } });
}

/** Zamknięcie aktywnego przydziału (przyjęcie, odrzucenie, wygaśnięcie, spotkanie umówione, kontakt stracony). */
export function zakonczPrzydzial(tx: Prisma.TransactionClient, zapytanieId: string, wynik: "PRZYJETY" | "ODRZUCONY" | "WYGASLY" | "COFNIETY" | "SPOTKANIE" | "STRACONY", kiedy = new Date()) {
  return tx.przydzialZapytania.updateMany({ where: { zapytanieId, wynik: "AKTYWNY" }, data: { wynik, zakonczono: kiedy } });
}

/**
 * Przekazanie zapytania dalej po wygaśnięciu albo odrzuceniu: kolejny instalator z regionu (wg kolejności przydziałów),
 * a po wyczerpaniu kandydatów lub limitu przekazań – kolejka ręczna nadzoru. Klient nie widzi przekazania.
 */
export async function przekazDalej(zapytanieId: string, powod: "WYGASLY" | "ODRZUCONY" | "STRACONY", zal: Zaleznosci, kto = "system"): Promise<{ nowy: string | null }> {
  const teraz = (zal.teraz ?? (() => new Date()))();
  const [u, pom] = await Promise.all([wczytajUstawienia(), wczytajPomostowe(db())]);
  // Połączenia pomostowe: własny limit przekazań (potem kolejka konsultanta Piecomatu).
  const maksPrzekazan = pom.wlaczony ? pom.maksPrzekazan : u.maksPrzekazan;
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
    const kandydat = wybierzNastepnego(kolejka, poprzedni, Math.max(0, poprzedni.length - 1), maksPrzekazan);
    await tx.zapytanie.update({
      where: { id: zapytanieId },
      data: { instalatorId: kandydat, status: kandydat ? "PRZYDZIELONE" : "DO_RECZNEGO_PRZYDZIALU", terminPrzyjecia: null, przyjeto: null },
    });
    await tx.logAudytu.create({ data: { akcja: "zapytanie.przekazanie", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto, powod, od: z.instalatorId, do: kandydat ?? (pom.wlaczony ? "kolejka konsultanta" : "kolejka ręczna") } } });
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
  if (inst.zablokowanoPrzydzialy) return { ok: false, blad: "Przydziały tej firmy są zablokowane (sprzeczności w oznaczeniach kontaktu). Najpierw zdejmij blokadę." };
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
