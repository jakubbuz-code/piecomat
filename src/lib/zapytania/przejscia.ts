import type { StatusZapytania } from "@/generated/prisma/enums";

/** Statusy, które instalator ustawia sam (panel albo API) po przyjęciu zapytania. */
export const STATUSY_PRACY = ["KONTAKT", "OGLEDZINY", "OFERTA", "MONTAZ", "WYGRANA", "PRZEGRANA"] as const;
export type StatusPracy = (typeof STATUSY_PRACY)[number];

export const ETYKIETY_STATUSU: Record<StatusZapytania, string> = {
  NOWE: "Nowe",
  OCZEKUJE_NA_SMS: "Czeka na kod SMS",
  DO_RECZNEGO_PRZYDZIALU: "Do ręcznego przydziału",
  PRZYDZIELONE: "Do przyjęcia",
  PRZYJETE: "Przyjęte",
  ODRZUCONE: "Odrzucone",
  KONTAKT: "Kontakt z klientem",
  OGLEDZINY: "Oględziny",
  OFERTA: "Oferta wysłana",
  MONTAZ: "Montaż",
  MONTAZ_ZAKONCZONY: "Montaż zakończony",
  WYGRANA: "Wygrana",
  PRZEGRANA: "Przegrana",
  WYGASLE: "Wygasłe",
};

/** „Montaż zakończony” ustawia się osobną akcją (zapis urządzenia i daty montażu – 15c), nie z listy statusów. */
const PO_PRZYJECIU: StatusZapytania[] = ["PRZYJETE", ...STATUSY_PRACY, "MONTAZ_ZAKONCZONY"];

/** Dane kontaktowe klienta instalator widzi dopiero po przyjęciu zapytania. */
export const widocznyKontakt = (s: StatusZapytania) => PO_PRZYJECIU.includes(s);

export type Wynik = { ok: true } | { ok: false; blad: string };
const blad = (b: string): Wynik => ({ ok: false, blad: b });

/** Czy instalator może przejść z bieżącego statusu do nowego. */
export function przejscie(obecny: StatusZapytania, nowy: StatusZapytania): Wynik {
  if (obecny === nowy) return blad("Zapytanie ma już ten status.");
  if (nowy === "PRZYJETE" || nowy === "ODRZUCONE") {
    return obecny === "PRZYDZIELONE" ? { ok: true } : blad("Przyjąć albo odrzucić można tylko zapytanie oczekujące na przyjęcie.");
  }
  if (!(STATUSY_PRACY as readonly string[]).includes(nowy)) return blad("Tego statusu nie ustawia instalator.");
  // Po zapisaniu montażu (urządzenie, przeglądy, opinia) zlecenie można już tylko zamknąć wygraną.
  if (obecny === "MONTAZ_ZAKONCZONY") return nowy === "WYGRANA" ? { ok: true } : blad("Po zakończeniu montażu można ustawić tylko status „Wygrana”.");
  // Zmiana statusu pracy bez wcześniejszego przyjęcia (np. przez API) oznacza przyjęcie.
  if (obecny === "PRZYDZIELONE" || PO_PRZYJECIU.includes(obecny)) return { ok: true };
  return blad("Zapytanie jest zamknięte (odrzucone albo wygasłe).");
}

export const POWODY_NIEPOPRAWNEGO = [
  "Fałszywy lub nieaktywny numer telefonu",
  "Klient nie składał zapytania",
  "Dane fikcyjne lub niespójne",
  "Duplikat zapytania",
  "Inny powód",
] as const;

/** Zgłosić niepoprawne zapytanie można po przyjęciu (gdy instalator zobaczył dane kontaktowe), raz na zapytanie. */
export function mozeZglosic(status: StatusZapytania, jestZgloszenie: boolean): Wynik {
  if (jestZgloszenie) return blad("To zapytanie zostało już zgłoszone.");
  if (!widocznyKontakt(status)) return blad("Zgłoszenie jest możliwe po przyjęciu zapytania.");
  if (status === "WYGRANA") return blad("Zapytanie zakończone wygraną nie może być zgłoszone jako niepoprawne.");
  if (status === "MONTAZ_ZAKONCZONY") return blad("Zapytanie z zapisanym montażem nie może być zgłoszone jako niepoprawne.");
  return { ok: true };
}

export function sprawdzPowod(powod: string, opis: string): Wynik {
  if (!(POWODY_NIEPOPRAWNEGO as readonly string[]).includes(powod)) return blad("Wybierz powód zgłoszenia.");
  if (powod === "Inny powód" && opis.trim().length < 10) return blad("Przy „Inny powód” opisz problem (min. 10 znaków).");
  return { ok: true };
}

// ───────── Weryfikacja konfiguracji przed płatnością (sekcja 11) ─────────

export type DecyzjaKonfiguracji = "ZATWIERDZONA" | "POPRAWIONA" | "OGLEDZINY";
export const ETYKIETY_KONFIGURACJI: Record<"NIEZWERYFIKOWANA" | DecyzjaKonfiguracji, string> = {
  NIEZWERYFIKOWANA: "Czeka na weryfikację instalatora",
  ZATWIERDZONA: "Zatwierdzona przez instalatora",
  POPRAWIONA: "Poprawiona przez instalatora",
  OGLEDZINY: "Potrzebne oględziny",
};

/** Weryfikuje instalator po przyjęciu zapytania; poprawka wymaga opisu zmian, oględziny – krótkiej informacji. */
export function decyzjaKonfiguracji(status: StatusZapytania, decyzja: DecyzjaKonfiguracji, uwagi: string, zmianyBom = false): Wynik {
  if (!widocznyKontakt(status)) return blad("Konfigurację weryfikuje się po przyjęciu zapytania.");
  if (status === "PRZEGRANA") return blad("Zapytanie jest zamknięte (przegrana).");
  // Przy zmianie BOM opis zmian powstaje automatycznie; sam opis poprawki – min. 10 znaków.
  if (decyzja === "POPRAWIONA" && !zmianyBom && uwagi.trim().length < 10) return blad("Opisz poprawki konfiguracji (min. 10 znaków) albo zmień pozycje zestawu.");
  if (uwagi.length > 2000) return blad("Za długi opis (maks. 2000 znaków).");
  return { ok: true };
}

/** Dopiero zatwierdzona (także po poprawce) konfiguracja może zostać opłacona. */
export const mozeOplacic = (konfiguracja: string) => konfiguracja === "ZATWIERDZONA" || konfiguracja === "POPRAWIONA";
