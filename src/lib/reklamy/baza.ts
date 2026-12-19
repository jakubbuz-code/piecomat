import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { dataPolska, kwotyZBrutto, type Nabywca, type PozycjaFaktury } from "@/lib/portfel/faktury";
import { poprawnyNip, type UstawieniaFaktur } from "@/lib/portfel/ustawienia";
import { KLUCZ_REKLAM, scalFlage } from "@/lib/moduly/flagi";
import { SLOTY, type IdSlotu } from "./sloty";
import { wybierzKampanie, type Kontekst } from "./wybor";
import { TYPY_PODGLADU, type TypPliku } from "@/lib/pliki/sygnatury";

/** Reklamy (15g) – operacje na bazie. Klient bazy przekazywany z zewnątrz (testy, serwer). */

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };

export async function reklamyWlaczone(p: PrismaClient): Promise<boolean> {
  return scalFlage((await p.konfiguracja.findUnique({ where: { klucz: KLUCZ_REKLAM } }))?.wartosc).wlaczony;
}

const kreacjaOk = (k: { status: string; typ: string; usunieto: Date | null } | null) => !!k && !k.usunieto && k.status === "ZIELONY" && TYPY_PODGLADU.includes(k.typ as TypPliku);

export interface ReklamaDoWyswietlenia {
  id: string;
  tytul: string;
  tekst: string | null;
  tekstAlternatywny: string;
  reklamodawca: string;
  oznaczenie: "Reklama" | "Partner";
  szerokosc: number;
  wysokosc: number;
  demo: boolean;
}

/** Kampania dla slotu w danym kontekście albo null (moduł wyłączony, brak kampanii – slot niewidoczny). */
export async function reklamaDlaSlotu(p: PrismaClient, slot: IdSlotu, c: Kontekst, teraz = new Date()): Promise<ReklamaDoWyswietlenia | null> {
  if (!(await reklamyWlaczone(p))) return null;
  const lista = await p.kampaniaReklamowa.findMany({
    where: { slot, status: "ZAAKCEPTOWANA", od: { lte: teraz }, do: { gte: teraz } },
    include: { kreacja: { select: { status: true, typ: true, usunieto: true } } },
  });
  if (!lista.length) return null;
  const sumy = await p.statystykaKampanii.groupBy({ by: ["kampaniaId"], where: { kampaniaId: { in: lista.map((k) => k.id) } }, _sum: { wyswietlenia: true } });
  const wysw = new Map(sumy.map((s) => [s.kampaniaId, s._sum.wyswietlenia ?? 0]));
  const k = wybierzKampanie(lista.map((k) => ({ ...k, wyswietlenia: wysw.get(k.id) ?? 0, maKreacje: kreacjaOk(k.kreacja) })), slot, c, teraz);
  if (!k) return null;
  const s = SLOTY[slot];
  return { id: k.id, tytul: k.tytul, tekst: k.tekst, tekstAlternatywny: k.tekstAlternatywny ?? k.tytul, reklamodawca: k.reklamodawca, oznaczenie: s.oznaczenie, szerokosc: s.szerokosc, wysokosc: s.wysokosc, demo: k.demo };
}

/** Kampania, którą wolno teraz pokazać publicznie (kreacja, klik). */
export async function kampaniaPubliczna(p: PrismaClient, id: string, teraz = new Date()) {
  if (!(await reklamyWlaczone(p))) return null;
  const k = await p.kampaniaReklamowa.findUnique({ where: { id }, include: { kreacja: true } });
  if (!k || k.status !== "ZAAKCEPTOWANA" || teraz < k.od || teraz > k.do || !kreacjaOk(k.kreacja)) return null;
  return k;
}

/** Dzień licznika dziennego: data kalendarzowa w strefie Europe/Warsaw (kolumna typu DATE, zapisywana jako północ UTC tej daty). */
export const dzienLicznika = (d: Date) => new Date(`${dataPolska(d).iso}T00:00:00Z`);

/**
 * Zliczenie wyświetlenia albo kliknięcia – wyłącznie licznik dzienny kampanii (bez IP, ciasteczek, identyfikatorów).
 * Wywołujący sprawdza wcześniej zgodę cookies statystyczne.
 */
export async function zliczZdarzenie(p: PrismaClient, kampaniaId: string, rodzaj: "wyswietlenie" | "klikniecie", teraz = new Date()) {
  const dzien = dzienLicznika(teraz);
  const pole = rodzaj === "wyswietlenie" ? "wyswietlenia" : "klikniecia";
  await p.statystykaKampanii.upsert({
    where: { kampaniaId_dzien: { kampaniaId, dzien } },
    update: { [pole]: { increment: 1 } },
    create: { kampaniaId, dzien, [pole]: 1 },
  });
}

/** Raport dla reklamodawcy: dzień, wyświetlenia, kliknięcia, CTR. */
export async function raportKampanii(p: PrismaClient, kampaniaId: string) {
  const dni = await p.statystykaKampanii.findMany({ where: { kampaniaId }, orderBy: { dzien: "asc" } });
  const suma = dni.reduce((a, d) => ({ wyswietlenia: a.wyswietlenia + d.wyswietlenia, klikniecia: a.klikniecia + d.klikniecia }), { wyswietlenia: 0, klikniecia: 0 });
  return { dni, suma };
}

const audyt = (tx: Prisma.TransactionClient, akcja: string, obiekt: string, id: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt, obiektId: id, zmiany: zmiany as Prisma.InputJsonValue } });

/**
 * Faktura robocza za kampanię (15i). Wymaga ceny kampanii (pusta = do ustalenia → faktura niedostępna), stawki VAT
 * z ustawień i danych reklamodawcy (nazwa, NIP). Jedna faktura na kampanię (poza odrzuconymi przez KSeF).
 */
export async function utworzFaktureKampanii(p: PrismaClient, kampaniaId: string, u: UstawieniaFaktur, kto: string): Promise<Wynik<{ id: string }>> {
  if (u.stawkaVatProc == null) return { ok: false, blad: "Fakturowanie wyłączone: stawka VAT do ustalenia w ustawieniach." };
  return p.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`faktura-kampanii:${kampaniaId}`}))`;
    const k = await tx.kampaniaReklamowa.findUnique({ where: { id: kampaniaId }, include: { faktury: { where: { status: { not: "ODRZUCONA" } } } } });
    if (!k) return { ok: false, blad: "Nie znaleziono kampanii." } as const;
    if (k.cenaGrosze == null) return { ok: false, blad: "Cena kampanii: do ustalenia – faktura niedostępna." } as const;
    if (k.status !== "ZAAKCEPTOWANA" && k.status !== "ZAKONCZONA" && k.status !== "WSTRZYMANA") return { ok: false, blad: "Fakturę wystawia się dla zaakceptowanej kampanii." } as const;
    if (!k.reklamodawcaNip || !poprawnyNip(k.reklamodawcaNip)) return { ok: false, blad: "Uzupełnij poprawny NIP reklamodawcy." } as const;
    if (k.faktury.length) return { ok: true, id: k.faktury[0].id } as const;
    const kw = kwotyZBrutto(k.cenaGrosze, u.stawkaVatProc!);
    const okres = `${dataPolska(k.od).iso} – ${dataPolska(k.do).iso}`;
    const pozycje: PozycjaFaktury[] = [{ nazwa: `Kampania reklamowa „${k.nazwa}” (${SLOTY[k.slot as IdSlotu]?.nazwa ?? k.slot}, ${okres})`, ilosc: 1, bruttoGrosze: k.cenaGrosze }];
    const nabywca: Nabywca = { nazwa: k.reklamodawca, nip: k.reklamodawcaNip, adres: k.reklamodawcaAdres };
    const f = await tx.faktura.create({
      data: {
        rodzaj: "reklama", kampaniaId: k.id, sprzedawca: { ...u.sprzedawca }, nabywca: { ...nabywca },
        pozycje: pozycje as unknown as Prisma.InputJsonValue, stawkaVatProc: u.stawkaVatProc!, ...kw, utworzyl: kto, demo: k.demo,
      },
    });
    await audyt(tx, "faktura.robocza", "Faktura", f.id, { kto, kampaniaId, bruttoGrosze: kw.bruttoGrosze, stawkaVatProc: u.stawkaVatProc });
    return { ok: true, id: f.id } as const;
  });
}
