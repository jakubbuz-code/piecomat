import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { StatusLicencji } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { Sesja } from "@/lib/sesja";
import { czytajZDysku, usunZDysku, zapiszNaDysku } from "./katalog";
import { mozeOcenic, mozePobrac, mozeWyswietlic } from "./dostep";
import { MB, oczyscNazwe, sprawdzPlik, type TypPliku } from "./sygnatury";

export type WynikZapisu = { ok: true; id: string } | { ok: false; blad: string };
export interface PlikSprawdzony { nazwa: string; bajty: Uint8Array; typ: TypPliku }
export type WynikPrzygotowania = { ok: true; plik: PlikSprawdzony } | { ok: false; blad: string };

/** Pełne sprawdzenie pliku (rozmiar, sygnatura) bez zapisu – np. przed jakąkolwiek decyzją zależną od bazy. */
export async function przygotujPlik(plik: File, o: { dozwolone: TypPliku[]; maksBajtow: number }): Promise<WynikPrzygotowania> {
  if (plik.size > o.maksBajtow) return { ok: false, blad: `${oczyscNazwe(plik.name)}: plik większy niż ${Math.round(o.maksBajtow / MB)} MB.` };
  const bajty = new Uint8Array(await plik.arrayBuffer());
  const s = sprawdzPlik({ nazwa: plik.name, bajty }, o);
  if (!s.ok) return s;
  return { ok: true, plik: { nazwa: oczyscNazwe(plik.name), bajty, typ: s.typ } };
}

/** Zapis sprawdzonego pliku na dysku poza public/ i wpis Plik ze statusem żółtym. */
export async function zapiszSprawdzony(p: {
  plik: PlikSprawdzony; rodzaj: "zdjecie" | "certyfikat" | "polisa_oc" | "kreacja" | "dokument_wniosku" | "porownanie"; zapytanieId?: string; instalatorId?: string; tx?: Prisma.TransactionClient;
}): Promise<{ id: string }> {
  const { bajty } = p.plik;
  const klucz = await zapiszNaDysku(bajty);
  try {
    const r = await (p.tx ?? db()).plik.create({
      data: {
        rodzaj: p.rodzaj, nazwa: p.plik.nazwa, typ: p.plik.typ, rozmiar: bajty.length, klucz,
        sha256: createHash("sha256").update(bajty).digest("hex"), zapytanieId: p.zapytanieId ?? null, instalatorId: p.instalatorId ?? null,
      },
    });
    return { id: r.id };
  } catch (e) {
    await usunZDysku(klucz);
    throw e;
  }
}

/** Sprawdza plik (sygnatura, rozmiar), zapisuje na dysku poza public/ i dodaje wpis Plik ze statusem żółtym. */
export async function zapiszPlik(p: {
  plik: File; rodzaj: "zdjecie" | "certyfikat" | "polisa_oc"; dozwolone: TypPliku[]; maksBajtow: number;
  zapytanieId?: string; instalatorId?: string; tx?: Prisma.TransactionClient;
}): Promise<WynikZapisu> {
  const w = await przygotujPlik(p.plik, p);
  if (!w.ok) return w;
  return { ok: true, ...(await zapiszSprawdzony({ ...p, plik: w.plik })) };
}

/** Status Plik zapytania liczony do limitu: bez plików usuniętych (RODO). */
export const PLIKI_LICZONE = { usunieto: null } as const;
/** Zdjęcia zapytania (sekcja 11) – bez dokumentów wniosku o dotację, które mają własny limit. */
export const ZDJECIA_LICZONE = { ...PLIKI_LICZONE, rodzaj: "zdjecie" } as const;

const ktoZSesji = (s: Sesja) => ({ rola: s.rola, instalatorId: s.instalatorId });
const zZapytaniem = { zapytanie: { select: { instalatorId: true, status: true } } } as const;

/** Plik do wysłania przeglądarce – null, gdy brak uprawnień (wygląda jak „nie znaleziono”). */
export async function plikDlaSesji(id: string, s: Sesja, podglad: boolean) {
  const p = await db().plik.findUnique({ where: { id }, include: zZapytaniem });
  if (!p || !mozePobrac(ktoZSesji(s), p)) return null;
  const bajty = await czytajZDysku(p.klucz);
  return { plik: p, bajty, inline: podglad && mozeWyswietlic(p) };
}

export async function ocenPlik(id: string, status: StatusLicencji, s: Sesja, notatka: string | null): Promise<{ ok: true } | { ok: false; blad: string }> {
  const p = await db().plik.findUnique({ where: { id }, include: zZapytaniem });
  if (!p || !mozeOcenic(ktoZSesji(s), p)) return { ok: false, blad: "Nie znaleziono pliku." };
  if (status === "CZERWONY" && !(notatka ?? "").trim()) return { ok: false, blad: "Podaj powód odrzucenia pliku." };
  await db().$transaction([
    db().plik.update({ where: { id }, data: { status, sprawdzil: s.email, sprawdzono: new Date(), notatka: notatka?.trim().slice(0, 500) || null } }),
    db().logAudytu.create({ data: { akcja: "plik.ocena", obiekt: p.zapytanieId ? "Zapytanie" : "Instalator", obiektId: p.zapytanieId ?? p.instalatorId, zmiany: { kto: s.email, plikId: id, nazwa: p.nazwa, przed: p.status, po: status } } }),
  ]);
  return { ok: true };
}

/**
 * RODO: usunięcie treści plików zapytania z dysku; wpis zostaje jako ślad (bez nazwy pliku).
 * Plik oznaczamy jako usunięty dopiero po skutecznym usunięciu z dysku – błąd nie gubi go (kolejna retencja ponowi próbę).
 */
export async function usunPlikiZapytania(zapytanieId: string, teraz = new Date(), usun: (klucz: string) => Promise<void> = usunZDysku): Promise<{ usuniete: number; bledy: number }> {
  const pliki = await db().plik.findMany({ where: { zapytanieId, usunieto: null } });
  let usuniete = 0, bledy = 0;
  for (const p of pliki) {
    try {
      await usun(p.klucz);
    } catch (e) {
      bledy++;
      console.error(`RODO: nie usunięto pliku ${p.id} z dysku:`, e instanceof Error ? e.message : e);
      continue;
    }
    await db().plik.update({ where: { id: p.id }, data: { usunieto: teraz, nazwa: "(usunięto)", notatka: null } });
    usuniete++;
  }
  return { usuniete, bledy };
}
