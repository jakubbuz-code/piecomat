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

/** Sprawdza plik (sygnatura, rozmiar), zapisuje na dysku poza public/ i dodaje wpis Plik ze statusem żółtym. */
export async function zapiszPlik(p: {
  plik: File; rodzaj: "zdjecie" | "certyfikat" | "polisa_oc"; dozwolone: TypPliku[]; maksBajtow: number;
  zapytanieId?: string; instalatorId?: string; tx?: Prisma.TransactionClient;
}): Promise<WynikZapisu> {
  if (p.plik.size > p.maksBajtow) return { ok: false, blad: `${oczyscNazwe(p.plik.name)}: plik większy niż ${Math.round(p.maksBajtow / MB)} MB.` };
  const bajty = new Uint8Array(await p.plik.arrayBuffer());
  const s = sprawdzPlik({ nazwa: p.plik.name, bajty }, p);
  if (!s.ok) return s;
  const klucz = await zapiszNaDysku(bajty);
  try {
    const r = await (p.tx ?? db()).plik.create({
      data: {
        rodzaj: p.rodzaj, nazwa: oczyscNazwe(p.plik.name), typ: s.typ, rozmiar: bajty.length, klucz,
        sha256: createHash("sha256").update(bajty).digest("hex"), zapytanieId: p.zapytanieId ?? null, instalatorId: p.instalatorId ?? null,
      },
    });
    return { ok: true, id: r.id };
  } catch (e) {
    await usunZDysku(klucz);
    throw e;
  }
}

const ktoZSesji = (s: Sesja) => ({ rola: s.rola, instalatorId: s.instalatorId });
const zZapytaniem = { zapytanie: { select: { instalatorId: true } } } as const;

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

/** RODO: usunięcie treści plików zapytania z dysku; wpis zostaje jako ślad (bez nazwy pliku). */
export async function usunPlikiZapytania(zapytanieId: string, teraz = new Date()): Promise<number> {
  const pliki = await db().plik.findMany({ where: { zapytanieId, usunieto: null } });
  for (const p of pliki) {
    await usunZDysku(p.klucz);
    await db().plik.update({ where: { id: p.id }, data: { usunieto: teraz, nazwa: "(usunięto)", notatka: null } });
  }
  return pliki.length;
}
