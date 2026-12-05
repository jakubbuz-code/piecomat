import type { DaneDomu, Ocieplenie, Ogrzewanie, Paliwo } from "@/lib/dobor";
import type { PrzedzialRoku } from "@/lib/konfiguracja";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import type { StanKomina } from "@/lib/zestawy";
import type { Klasa } from "@/lib/typy";

type SP = Record<string, string | string[] | undefined>;
const s = (sp: SP, k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) ?? "";

export function daneZParametrow(sp: SP): DaneDomu {
  const liczba = (k: string) => { const n = parseFloat(s(sp, k).replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };
  const rok = s(sp, "rok");
  const ocieplenie = s(sp, "ocieplenie");
  const ogrzewanie = s(sp, "ogrzewanie");
  const paliwo = s(sp, "paliwo");
  return {
    kodPocztowy: s(sp, "kod"),
    metraz: liczba("metraz"),
    rokBudowy: (przedzialyRokuBudowy.some((p) => p.klucz === rok) ? rok : "nie_wiem") as PrzedzialRoku | "nie_wiem",
    ocieplenie: (["brak", "czesciowe", "pelne"].includes(ocieplenie) ? ocieplenie : "nie_wiem") as Ocieplenie,
    paliwo: (["wegiel", "pellet", "drewno", "gaz", "olej", "prad"].includes(paliwo) ? paliwo : "nie_wiem") as Paliwo | "nie_wiem",
    zuzycie: liczba("zuzycie"),
    ogrzewanie: (["grzejniki", "podlogowka", "mieszane"].includes(ogrzewanie) ? ogrzewanie : "nie_wiem") as Ogrzewanie,
    osoby: liczba("osoby"),
  };
}

export const klasaZParametru = (sp: SP): Klasa => (["budzet", "srednia", "premium"].includes(s(sp, "wersja")) ? s(sp, "wersja") : "srednia") as Klasa;
export const kominZParametru = (sp: SP): StanKomina => (["brak", "bez_wkladu", "z_wkladem"].includes(s(sp, "komin")) ? s(sp, "komin") : "nie_wiem") as StanKomina;

/**
 * Parametry, których nie przenosimy dalej (linki, PDF, /zapytanie, pola ukryte): dane o dochodzie gospodarstwa
 * liczymy wyłącznie w przeglądarce klienta – nie trafiają do adresów, logów ani nagłówka Referer.
 */
export const PARAMETRY_PRYWATNE = ["dochod", "gosp"] as const;

/** Parametry adresu bez danych prywatnych (do pól ukrytych formularzy i linków). */
export function parametryPubliczne(sp: SP): Record<string, string> {
  const wynik: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) {
    if ((PARAMETRY_PRYWATNE as readonly string[]).includes(k)) continue;
    if (typeof v === "string" && v) wynik[k] = v;
  }
  return wynik;
}

export function zParametrami(sp: SP, zmiany: Record<string, string>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(parametryPubliczne(sp))) q.set(k, v);
  for (const [k, v] of Object.entries(parametryPubliczne(zmiany))) q.set(k, v);
  return q.toString();
}

export const etykietyDomu = {
  ocieplenie: { brak: "brak ocieplenia", czesciowe: "ocieplenie częściowe", pelne: "pełne ocieplenie", nie_wiem: "ocieplenie: nie wiem" },
  ogrzewanie: { grzejniki: "grzejniki", podlogowka: "podłogówka", mieszane: "grzejniki + podłogówka", nie_wiem: "rodzaj ogrzewania: nie wiem" },
  komin: { brak: "brak komina", bez_wkladu: "murowany bez wkładu", z_wkladem: "z wkładem", nie_wiem: "nie wiem" },
};
