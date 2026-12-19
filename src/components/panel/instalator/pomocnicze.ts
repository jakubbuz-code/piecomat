import type { StatusZapytania } from "@/lib/typy";

/** Stały „teraz” w danych pokazowych (zgodny z src/lib/demo/operacje.ts). */
export const TERAZ = new Date("2026-12-05T11:00:00Z").getTime();
/** Czas na przyjęcie zapytania (pokazowo 2 h). */
export const CZAS_NA_PRZYJECIE_MIN = 120;

export function pozostaloMin(utworzono: string): number {
  return Math.round(CZAS_NA_PRZYJECIE_MIN - (TERAZ - new Date(utworzono).getTime()) / 60000);
}

export function licznikCzasu(utworzono: string): string {
  const m = pozostaloMin(utworzono);
  if (m <= 0) return "czas na przyjęcie minął";
  const g = Math.floor(m / 60);
  const r = m % 60;
  return `zostało ${g > 0 ? `${g} h ` : ""}${r} min`;
}

export const zakladki: { klucz: string; etykieta: string; statusy: StatusZapytania[] | null }[] = [
  { klucz: "wszystkie", etykieta: "Wszystkie", statusy: null },
  { klucz: "do-przyjecia", etykieta: "Do przyjęcia", statusy: ["przydzielone"] },
  { klucz: "w-toku", etykieta: "W toku", statusy: ["przyjete", "kontakt", "ogledziny", "oferta", "montaz"] },
  { klucz: "wygrane", etykieta: "Wygrane", statusy: ["wygrana"] },
  { klucz: "przegrane", etykieta: "Przegrane", statusy: ["przegrana"] },
  { klucz: "odrzucone", etykieta: "Odrzucone", statusy: ["odrzucone"] },
  { klucz: "wygasle", etykieta: "Wygasłe", statusy: ["wygasle"] },
];

export const rodzajOdznaki = (s: StatusZapytania): "ok" | "blad" | "weryfikacja" | "neutralna" =>
  s === "wygrana" || s === "przyjete" ? "ok" : s === "przegrana" || s === "odrzucone" || s === "wygasle" ? "blad" : s === "przydzielone" ? "weryfikacja" : "neutralna";
