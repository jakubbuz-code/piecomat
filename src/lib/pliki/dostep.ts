import type { StatusLicencji } from "@/generated/prisma/enums";
import { TYPY_PODGLADU, type TypPliku } from "./sygnatury";

/** Reguły dostępu do plików (czyste funkcje – testowane bez bazy). */
export interface KtoPyta { rola: "admin" | "nadzor" | "instalator"; instalatorId?: string }
export interface OpisPliku { status: StatusLicencji; typ: string; instalatorId: string | null; zapytanie: { instalatorId: string | null } | null; usunieto: Date | null }

export function mozePobrac(k: KtoPyta, p: OpisPliku): boolean {
  if (p.usunieto) return false;
  if (k.rola === "admin" || k.rola === "nadzor") return true;
  if (!k.instalatorId) return false;
  if (p.instalatorId) return p.instalatorId === k.instalatorId; // własne dokumenty firmy
  // Zdjęcia klienta: tylko instalator, któremu przydzielono zapytanie; odrzucone (czerwone) już nie.
  return !!p.zapytanie && p.zapytanie.instalatorId === k.instalatorId && p.status !== "CZERWONY";
}

/** Wyświetlenie w przeglądarce (np. miniatura) tylko po zielonym statusie i tylko dla bezpiecznych obrazów; reszta do pobrania. */
export const mozeWyswietlic = (p: { status: StatusLicencji; typ: string }) => p.status === "ZIELONY" && TYPY_PODGLADU.includes(p.typ as TypPliku);

/** Kto ocenia plik: zdjęcia klienta – przydzielony instalator (i nadzór); dokumenty instalatora – tylko nadzór. */
export function mozeOcenic(k: KtoPyta, p: OpisPliku): boolean {
  if (p.usunieto) return false;
  if (k.rola === "admin" || k.rola === "nadzor") return true;
  return !p.instalatorId && !!p.zapytanie && !!k.instalatorId && p.zapytanie.instalatorId === k.instalatorId;
}

export const ETYKIETY_STATUSU_PLIKU: Record<StatusLicencji, string> = { ZIELONY: "sprawdzony", ZOLTY: "do sprawdzenia", CZERWONY: "odrzucony" };
