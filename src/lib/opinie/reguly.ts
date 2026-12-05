import { z } from "zod";
import type { StatusZapytania } from "@/generated/prisma/enums";
import type { UstawieniaOpinii } from "@/lib/moduly/ustawienia";

/** Opinie o instalatorach (15b) – czyste funkcje. */

export const schematOpiniiKlienta = z.object({
  ocena: z.coerce.number({ error: "Wybierz ocenę." }).int("Wybierz ocenę od 1 do 5.").min(1, "Wybierz ocenę od 1 do 5.").max(5, "Wybierz ocenę od 1 do 5."),
  komentarz: z.string().trim().max(2000, "Komentarz może mieć najwyżej 2000 znaków."),
});

/** Tylko klient ze zrealizowanym zleceniem (zapisany montaż), raz na zlecenie, gdy zbieranie jest włączone. */
export function mozeWystawic(p: { status: StatusZapytania; maInstalacje: boolean; maOpinie: boolean; zanonimizowano: boolean }, u: UstawieniaOpinii): { ok: true } | { ok: false; blad: string } {
  if (!u.zbieranie) return { ok: false, blad: "Zbieranie opinii jest teraz wyłączone." };
  if (p.zanonimizowano) return { ok: false, blad: "Dane zapytania zostały usunięte." };
  if (!p.maInstalacje || (p.status !== "MONTAZ_ZAKONCZONY" && p.status !== "WYGRANA")) return { ok: false, blad: "Opinię można wystawić po zakończeniu montażu." };
  if (p.maOpinie) return { ok: false, blad: "Opinia do tego zlecenia została już wystawiona." };
  return { ok: true };
}

/** Publikacja na stronie: moduł włączony i opinia zatwierdzona w moderacji. */
export const publikowac = (u: UstawieniaOpinii) => u.wlaczony;

/** Wpływ na rekomendacje instalatora – tylko przy włączonym module i włączonym przełączniku wpływu. */
export const wplywNaRanking = (u: UstawieniaOpinii) => u.wlaczony && u.wplywNaRanking;

/** Średnia z zatwierdzonych opinii (bez opinii demo); null, gdy moduł wyłączony albo brak opinii (nic nie pokazujemy). */
export function sredniaPubliczna(opinie: { ocena: number; status: string; demo?: boolean }[], u: UstawieniaOpinii): { srednia: number; liczba: number } | null {
  if (!publikowac(u)) return null;
  const z = opinie.filter((o) => o.status === "ZATWIERDZONA" && !o.demo);
  if (!z.length) return null;
  return { srednia: Math.round((z.reduce((s, o) => s + o.ocena, 0) / z.length) * 10) / 10, liczba: z.length };
}

/**
 * Składnik rankingu z opinii dla rekomendacji instalatora: 0, dopóki wpływ jest wyłączony
 * (opinie nie zmieniają kolejności). Po włączeniu – średnia zatwierdzonych opinii (0–5).
 */
export function skladnikRankingu(opinie: { ocena: number; status: string; demo?: boolean }[], u: UstawieniaOpinii): number {
  if (!wplywNaRanking(u)) return 0;
  return sredniaPubliczna(opinie, u)?.srednia ?? 0;
}

export const ETYKIETY_OPINII = { OCZEKUJE: "czeka na moderację", ZATWIERDZONA: "zatwierdzona", ODRZUCONA: "odrzucona" } as const;
