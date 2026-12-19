import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { UMOWA_INSTALATORA } from "./rodzaje";

export interface StanUmowy {
  /** Obowiązująca wersja umowy w bazie; null = umowa jeszcze nie wgrana (do uzupełnienia przez admina). */
  aktualna: { id: string; wersja: number; tytul: string; tresc: string; obowiazujeOd: Date } | null;
  /** Czy firma zaakceptowała obowiązującą wersję. */
  zaakceptowana: boolean;
  akceptacje: { wersja: number; kiedy: Date; uzytkownik: string | null; ip: string | null }[];
}

export async function stanUmowy(instalatorId: string, teraz = new Date()): Promise<StanUmowy> {
  if (!bazaDostepna()) return { aktualna: null, zaakceptowana: false, akceptacje: [] };
  const [aktualna, akceptacje] = await Promise.all([
    db().trescPrawna.findFirst({ where: { rodzaj: UMOWA_INSTALATORA, obowiazujeOd: { lte: teraz } }, orderBy: { wersja: "desc" } }),
    db().akceptacjaUmowy.findMany({ where: { instalatorId }, include: { tresc: { select: { wersja: true } } }, orderBy: { kiedy: "desc" } }),
  ]);
  return {
    aktualna,
    zaakceptowana: !!aktualna && akceptacje.some((a) => a.trescId === aktualna.id),
    akceptacje: akceptacje.map((a) => ({ wersja: a.tresc.wersja, kiedy: a.kiedy, uzytkownik: a.uzytkownik, ip: a.ip })),
  };
}

/**
 * Akceptacja obowiązującej wersji umowy przez instalatora (sekcja 17): log z wersją, kontem, datą i IP.
 * `trescId` z formularza musi być wersją obowiązującą – akceptujemy tylko to, co instalator widział.
 */
export async function akceptujUmowe(a: { instalatorId: string; trescId: string; uzytkownik: string; ip: string | null; teraz?: Date }): Promise<{ ok: true } | { ok: false; blad: string }> {
  const teraz = a.teraz ?? new Date();
  const stan = await stanUmowy(a.instalatorId, teraz);
  if (!stan.aktualna) return { ok: false, blad: "Umowa nie została jeszcze opublikowana." };
  if (stan.aktualna.id !== a.trescId) return { ok: false, blad: "Treść umowy zmieniła się – odśwież stronę i przeczytaj nową wersję." };
  if (stan.zaakceptowana) return { ok: true };
  try {
    await db().$transaction([
      db().akceptacjaUmowy.create({ data: { trescId: a.trescId, instalatorId: a.instalatorId, uzytkownik: a.uzytkownik, ip: a.ip, kiedy: teraz } }),
      db().instalator.update({ where: { id: a.instalatorId }, data: { umowaZaakceptowano: teraz } }),
      db().logAudytu.create({ data: { akcja: "umowa.akceptacja", obiekt: "Instalator", obiektId: a.instalatorId, zmiany: { kto: a.uzytkownik, wersja: stan.aktualna.wersja, ip: a.ip } } }),
    ]);
  } catch (e) {
    // Równoległa akceptacja tej samej wersji (podwójne kliknięcie, dwie karty): unikalny klucz – umowa już zaakceptowana.
    if ((e as { code?: string }).code === "P2002") return { ok: true };
    throw e;
  }
  return { ok: true };
}
