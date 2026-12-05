import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { dataPolska, kwotyZBrutto, mozliwePrzejscie, numerFaktury, seriaFaktury, type DaneFakturyKsef, type Nabywca, type PozycjaFaktury, type StatusFaktury } from "./faktury";
import type { AdapterKsef } from "./ksef";
import { brakiSprzedawcy, type UstawieniaFaktur } from "./ustawienia";

/** Operacje na fakturach w bazie. Klient bazy przekazywany z zewnątrz (testy, serwer). */

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };
const OPCJE_TX = { maxWait: 20_000, timeout: 20_000 } as const;

const audyt = (tx: Prisma.TransactionClient, akcja: string, id: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt: "Faktura", obiektId: id, zmiany: zmiany as Prisma.InputJsonValue } });

/**
 * Faktura robocza do opłaconego doładowania. Jedna faktura na płatność (unikalne platnoscId).
 * Tworzy ją nadzór ręcznie – sposób fakturowania doładowań czeka na potwierdzenie księgowej.
 */
export async function utworzRoboczaZDoladowania(p: PrismaClient, platnoscId: string, u: UstawieniaFaktur, kto: string): Promise<Wynik<{ id: string }>> {
  if (u.stawkaVatProc == null) return { ok: false, blad: "Fakturowanie wyłączone: stawka VAT do ustalenia w ustawieniach." };
  const pl = await p.platnoscPortfela.findUnique({ where: { id: platnoscId }, include: { instalator: true, faktura: true } });
  if (!pl) return { ok: false, blad: "Nie znaleziono płatności." };
  if (pl.status !== "OPLACONA") return { ok: false, blad: "Fakturę można utworzyć tylko do opłaconej płatności." };
  if (pl.faktura) return { ok: true, id: pl.faktura.id };
  const kw = kwotyZBrutto(pl.kwotaGrosze, u.stawkaVatProc);
  const pozycje: PozycjaFaktury[] = [{ nazwa: "Doładowanie portfela Piecomat", ilosc: 1, bruttoGrosze: pl.kwotaGrosze }];
  const nabywca: Nabywca = { nazwa: pl.instalator.nazwa, nip: pl.instalator.nip, adres: null };
  try {
    const f = await p.$transaction(async (tx) => {
      const f = await tx.faktura.create({
        data: {
          rodzaj: "doladowanie", instalatorId: pl.instalatorId, platnoscId: pl.id, sprzedawca: { ...u.sprzedawca }, nabywca: { ...nabywca },
          pozycje: pozycje as unknown as Prisma.InputJsonValue, stawkaVatProc: u.stawkaVatProc!, ...kw, utworzyl: kto, demo: pl.testowa,
        },
      });
      await audyt(tx, "faktura.robocza", f.id, { kto, platnoscId, bruttoGrosze: kw.bruttoGrosze, stawkaVatProc: u.stawkaVatProc });
      return f;
    }, OPCJE_TX);
    return { ok: true, id: f.id };
  } catch (e) {
    // Równoległe utworzenie tej samej faktury: unikalne platnoscId.
    const ist = await p.faktura.findUnique({ where: { platnoscId } });
    if (ist) return { ok: true, id: ist.id };
    throw e;
  }
}

type FakturaZBazy = Awaited<ReturnType<PrismaClient["faktura"]["findUniqueOrThrow"]>>;

export const daneDoKsef = (f: FakturaZBazy): DaneFakturyKsef => ({
  numer: f.numer!, dataWystawienia: f.dataWystawienia!, sprzedawca: f.sprzedawca as unknown as DaneFakturyKsef["sprzedawca"],
  nabywca: f.nabywca as unknown as Nabywca, pozycje: f.pozycje as unknown as PozycjaFaktury[], stawkaVatProc: f.stawkaVatProc,
  kwoty: { nettoGrosze: f.nettoGrosze, vatGrosze: f.vatGrosze, bruttoGrosze: f.bruttoGrosze },
});

/**
 * Wystawienie i wysyłka do KSeF: nadanie numeru (ciągły licznik roczny, w transakcji), aktualne dane sprzedawcy,
 * status WYSLANA i numer referencyjny z adaptera. Ponowne wywołanie dla wysłanej faktury nic nie zmienia.
 */
export async function wyslijDoKsef(p: PrismaClient, id: string, u: UstawieniaFaktur, ksef: AdapterKsef, kto: string, teraz = new Date()): Promise<Wynik> {
  const braki = brakiSprzedawcy(u.sprzedawca);
  if (braki.length) return { ok: false, blad: `Uzupełnij dane sprzedawcy w ustawieniach (${braki.join(", ")}).` };
  const przed = await p.faktura.findUnique({ where: { id }, select: { demo: true } });
  if (przed && zablokowanaTestowa(przed, ksef)) return { ok: false, blad: BLAD_TESTOWEJ };
  const f = await p.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`faktura:${id}`}))`;
    const f = await tx.faktura.findUnique({ where: { id } });
    if (!f || f.status !== "ROBOCZA") return f;
    // Rok numeracji w strefie polskiej, niezależnie od strefy serwera (1.01 00:30 w Polsce to w UTC jeszcze 31.12).
    const { rok } = dataPolska(teraz);
    const seria = seriaFaktury(f.demo);
    const l = await tx.licznikFaktur.upsert({ where: { seria_rok: { seria, rok } }, update: { ostatni: { increment: 1 } }, create: { seria, rok, ostatni: 1 } });
    const numer = numerFaktury(rok, l.ostatni, seria);
    const n = await tx.faktura.update({ where: { id }, data: { numer, dataWystawienia: teraz, sprzedawca: { ...u.sprzedawca }, status: "WYSLANA", wyslano: teraz, srodowiskoKsef: ksef.srodowisko } });
    await audyt(tx, "faktura.wyslana", id, { kto, numer, srodowisko: ksef.srodowisko });
    return n;
  }, OPCJE_TX);
  if (!f) return { ok: false, blad: "Nie znaleziono faktury." };
  if (f.numerReferencyjnyKsef || f.status !== "WYSLANA") return { ok: true };
  if (zablokowanaTestowa(f, ksef)) return { ok: false, blad: BLAD_TESTOWEJ };
  const { numerReferencyjny } = await ksef.wyslij(daneDoKsef(f));
  await p.faktura.update({ where: { id }, data: { numerReferencyjnyKsef: numerReferencyjny } });
  return { ok: true };
}

/** Faktura z płatności testowej (demo) może trafić wyłącznie do atrapy KSeF. */
const BLAD_TESTOWEJ = "Faktura z płatności testowej nie może być wysłana do KSeF (dozwolona tylko atrapa).";
const zablokowanaTestowa = (f: { demo: boolean }, ksef: AdapterKsef) => f.demo && ksef.srodowisko !== "atrapa";

/** Odpytanie KSeF o status wysłanej faktury: PRZYJETA (z numerem KSeF) albo ODRZUCONA (z komunikatem). */
export async function sprawdzStatusKsef(p: PrismaClient, id: string, ksef: AdapterKsef, kto: string): Promise<Wynik<{ status: StatusFaktury }>> {
  const f = await p.faktura.findUnique({ where: { id } });
  if (!f) return { ok: false, blad: "Nie znaleziono faktury." };
  if (f.status !== "WYSLANA") return { ok: true, status: f.status };
  if (zablokowanaTestowa(f, ksef)) return { ok: false, blad: BLAD_TESTOWEJ };
  if (!f.numerReferencyjnyKsef) {
    // Wysyłka przerwana po nadaniu numeru – ponawiamy samą wysyłkę.
    const { numerReferencyjny } = await ksef.wyslij(daneDoKsef(f));
    await p.faktura.update({ where: { id }, data: { numerReferencyjnyKsef: numerReferencyjny } });
    f.numerReferencyjnyKsef = numerReferencyjny;
  }
  const s = await ksef.status(f.numerReferencyjnyKsef, daneDoKsef(f));
  if (s.status === "PRZETWARZANIE") return { ok: true, status: "WYSLANA" };
  if (!mozliwePrzejscie("WYSLANA", s.status)) return { ok: false, blad: "Niedozwolona zmiana statusu." };
  await p.$transaction(async (tx) => {
    const n = await tx.faktura.updateMany({
      where: { id, status: "WYSLANA" },
      data: s.status === "PRZYJETA" ? { status: "PRZYJETA", numerKsef: s.numerKsef, rozstrzygnieto: new Date(), komunikatKsef: null } : { status: "ODRZUCONA", komunikatKsef: s.komunikat, rozstrzygnieto: new Date() },
    });
    if (n.count) await audyt(tx, `faktura.${s.status.toLowerCase()}`, id, { kto, ...(s.status === "PRZYJETA" ? { numerKsef: s.numerKsef } : { komunikat: s.komunikat }) });
  }, OPCJE_TX);
  return { ok: true, status: s.status };
}
