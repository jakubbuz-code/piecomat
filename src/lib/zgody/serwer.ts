import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { RODZAJE_TRESCI, rodzajTresci, wersjaDoLogu, wybierzAktualna, type TrescAktualna } from "./rodzaje";

/** Obowiązujące treści dla rodzajów (zgody w formularzach, umowa w panelu instalatora). */
export async function aktualneTresci(rodzaje: string[], teraz = new Date()): Promise<Record<string, TrescAktualna>> {
  const wiersze = bazaDostepna() ? await db().trescPrawna.findMany({ where: { rodzaj: { in: rodzaje } } }) : [];
  const wynik: Record<string, TrescAktualna> = {};
  for (const r of rodzaje) {
    const a = wybierzAktualna(r, wiersze.filter((w) => w.rodzaj === r), teraz);
    if (a) wynik[r] = a;
  }
  return wynik;
}

/** Wersje zgód do logu: { rodzaj → wersja } z pól ukrytych `wersja_<rodzaj>` formularza, zweryfikowane z bazą. */
export async function wersjeDoLogu(rodzaje: string[], f: FormData | Record<string, string>, teraz = new Date()): Promise<Record<string, number>> {
  const wiersze = bazaDostepna() ? await db().trescPrawna.findMany({ where: { rodzaj: { in: rodzaje }, obowiazujeOd: { lte: teraz } }, select: { rodzaj: true, wersja: true } }) : [];
  const pobierz = (k: string) => (f instanceof FormData ? f.get(k) : f[k]);
  return Object.fromEntries(rodzaje.map((r) => {
    const w = wiersze.filter((x) => x.rodzaj === r).map((x) => x.wersja);
    // Wersja 1 z kodu (treść startowa) pozostaje ważna dla formularzy otwartych przed publikacją nowej wersji.
    const dozwolone = [...new Set([...(rodzajTresci(r)?.domyslna != null || w.length === 0 ? [1] : []), ...w])];
    return [r, wersjaDoLogu(pobierz(`wersja_${r}`), dozwolone, Math.max(...dozwolone))];
  }));
}

/** Publikacja nowej wersji (admin): numer = poprzednia + 1; poprzednie wersje zostają (historia, log zgód). */
export async function opublikujWersje(rodzaj: string, d: { tytul: string; tresc: string; obowiazujeOd: Date; autor: string }) {
  if (!RODZAJE_TRESCI.some((r) => r.rodzaj === rodzaj)) throw new Error("Nieznany rodzaj treści.");
  return db().$transaction(async (tx) => {
    const ost = await tx.trescPrawna.findFirst({ where: { rodzaj }, orderBy: { wersja: "desc" } });
    // Brak wersji w bazie, a treść v1 była w kodzie → nowa treść to v2 (v1 z kodu zostaje w logu zgód).
    const zKodu = RODZAJE_TRESCI.find((r) => r.rodzaj === rodzaj)?.domyslna != null;
    const wersja = ost ? ost.wersja + 1 : zKodu ? 2 : 1;
    return tx.trescPrawna.create({ data: { rodzaj, wersja, tytul: d.tytul, tresc: d.tresc, obowiazujeOd: d.obowiazujeOd, autor: d.autor } });
  });
}
