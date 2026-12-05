import type { StatusLicencji, StatusZapytania } from "@/generated/prisma/enums";
import { widocznyKontakt } from "@/lib/zapytania/przejscia";
import { TYPY_PODGLADU, type TypPliku } from "./sygnatury";

/** Reguły dostępu do plików (czyste funkcje – testowane bez bazy). */
export interface KtoPyta { rola: "admin" | "nadzor" | "instalator"; instalatorId?: string }
export interface OpisPliku { status: StatusLicencji; typ: string; instalatorId: string | null; zapytanie: { instalatorId: string | null; status: StatusZapytania } | null; usunieto: Date | null }

export function mozePobrac(k: KtoPyta, p: OpisPliku): boolean {
  if (p.usunieto) return false;
  if (k.rola === "admin" || k.rola === "nadzor") return true;
  if (!k.instalatorId) return false;
  if (p.instalatorId) return p.instalatorId === k.instalatorId; // własne dokumenty firmy
  // Zdjęcia klienta: tylko instalator, któremu przydzielono zapytanie, i dopiero po przyjęciu (ta sama reguła co dane kontaktowe);
  // odrzucone (czerwone) już nie.
  return zapytanieInstalatora(k, p) && p.status !== "CZERWONY";
}

/** Wyświetlenie w przeglądarce (np. miniatura) tylko po zielonym statusie i tylko dla bezpiecznych obrazów; reszta do pobrania. */
export const mozeWyswietlic = (p: { status: StatusLicencji; typ: string }) => p.status === "ZIELONY" && TYPY_PODGLADU.includes(p.typ as TypPliku);

/** Kto ocenia plik: zdjęcia klienta – przydzielony instalator (i nadzór); dokumenty instalatora – tylko nadzór. */
export function mozeOcenic(k: KtoPyta, p: OpisPliku): boolean {
  if (p.usunieto) return false;
  if (k.rola === "admin" || k.rola === "nadzor") return true;
  return !p.instalatorId && zapytanieInstalatora(k, p);
}

/** Pliki klienta (także ich nazwy i liczba) są dla instalatora widoczne dopiero po przyjęciu zapytania. */
export const plikiKlientaWidoczne = (status: StatusZapytania) => widocznyKontakt(status);

const zapytanieInstalatora = (k: KtoPyta, p: OpisPliku) =>
  !!p.zapytanie && !!k.instalatorId && p.zapytanie.instalatorId === k.instalatorId && plikiKlientaWidoczne(p.zapytanie.status);

export const ETYKIETY_STATUSU_PLIKU: Record<StatusLicencji, string> = { ZIELONY: "sprawdzony", ZOLTY: "do sprawdzenia", CZERWONY: "odrzucony" };
