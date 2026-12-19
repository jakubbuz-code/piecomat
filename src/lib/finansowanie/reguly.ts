import type { PrzykladReprezentatywny, UstawieniaFinansowania } from "@/lib/moduly/ustawienia";
import { trybDemo } from "@/lib/portfel/tryb";
import { zlote } from "@/lib/portfel/ustawienia";

/**
 * Finansowanie (15e) – czyste funkcje. Kalkulator i przykład reprezentatywny WYŁĄCZNIE z parametrów partnera
 * wpisanych w panelu. Żadnych własnych stóp ani RRSO: pusty parametr = moduł ukryty.
 */

export function przykladKompletny(p: PrzykladReprezentatywny): boolean {
  return Object.values(p).every((v) => v != null);
}

/** Czy adapter partnera to atrapa (partner niewybrany) i czy instancja działa w trybie demo. */
export interface KontekstPartnera { atrapa: boolean; demo: boolean }
export const kontekstPartnera = (): KontekstPartnera => ({ atrapa: partnerFinansowy().nazwa === atrapaPartnera.nazwa, demo: trybDemo() });

/** Powody, dla których moduł jest ukryty (pusta lista = widoczny). Atrapa partnera ukrywa moduł poza DEMO_MODE. */
export function brakiFinansowania(u: UstawieniaFinansowania, k: KontekstPartnera = kontekstPartnera()): string[] {
  const b: string[] = [];
  if (!u.wlaczony) b.push("moduł wyłączony");
  if (k.atrapa && !k.demo) b.push("partner finansowy niewybrany (atrapa)");
  if (!u.partner.trim()) b.push("nazwa partnera");
  if (u.rrsoProc == null) b.push("RRSO");
  if (u.oprocentowanieProc == null) b.push("oprocentowanie");
  if (u.prowizjaProc == null) b.push("prowizja");
  if (!u.okresyMies.length) b.push("okresy kredytowania");
  if (!przykladKompletny(u.przyklad)) b.push("przykład reprezentatywny (wszystkie pola)");
  return b;
}

export const modulWidoczny = (u: UstawieniaFinansowania, k: KontekstPartnera = kontekstPartnera()) => brakiFinansowania(u, k).length === 0;

/** Piecomat nie liczy rat. Pokazujemy wyłącznie ratę z przykładu reprezentatywnego podanego przez partnera. */
export const RATA_DO_WERYFIKACJI = "do weryfikacji u partnera";
export function rataZPrzykladu(p: Pick<PrzykladReprezentatywny, "rataGrosze">): string {
  return p.rataGrosze != null ? zlote(p.rataGrosze) : RATA_DO_WERYFIKACJI;
}

export const NIE_PRZEKAZANO_ATRAPA = "Partner finansowy nie jest jeszcze wybrany – wniosek nie został przekazany.";

export function sprawdzKwote(kwotaGrosze: number, okresMies: number, u: UstawieniaFinansowania): string | null {
  if (!Number.isSafeInteger(kwotaGrosze) || kwotaGrosze <= 0) return "Podaj kwotę.";
  if (u.kwotaMinGrosze != null && kwotaGrosze < u.kwotaMinGrosze) return "Kwota poniżej minimum partnera.";
  if (u.kwotaMaxGrosze != null && kwotaGrosze > u.kwotaMaxGrosze) return "Kwota powyżej maksimum partnera.";
  if (!u.okresyMies.includes(okresMies)) return "Wybierz okres z listy.";
  return null;
}

/** Adapter partnera finansowego. Partner zostanie wybrany później – do tego czasu atrapa. */
export interface DanePartnera { numerZapytania: string; imie: string; telefon: string; email: string | null; kwotaGrosze: number; okresMies: number }
export interface PartnerFinansowy {
  nazwa: string;
  przekaz(d: DanePartnera): Promise<{ ok: boolean; idPartnera: string | null; odpowiedz: string }>;
}
export const atrapaPartnera: PartnerFinansowy = {
  nazwa: "atrapa",
  przekaz: async () => ({ ok: false, idPartnera: null, odpowiedz: "nie przekazano – partner finansowy niewybrany (atrapa)" }),
};

/** Adapter partnera: do wyboru partnera – atrapa (nic nie wychodzi poza Piecomat). */
export const partnerFinansowy = (): PartnerFinansowy => atrapaPartnera;
