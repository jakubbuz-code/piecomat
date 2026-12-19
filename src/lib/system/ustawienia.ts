import { z } from "zod";

/**
 * Ustawienia zadań kontrolnych i progów alertów (sekcja 16) – edycja w /panel/system, zapis w tabeli Konfiguracja.
 * Wartości domyślne to wyłącznie progi techniczne działania serwisu (jak często, ile, jak długo czekać) – nie dane o produktach.
 * null przy kontroli = kontrola wyłączona (np. wiek cen: null = nie sprawdzaj).
 */
export const KLUCZ_USTAWIEN_SYSTEMU = "system.kontrole";
export const KLUCZ_STANU_KONTROLI = "system.kontrole.stan";
export const KLUCZ_STANU_ALERTOW = "system.alerty";

const calk = (min: number, max: number) => z.number().int().min(min).max(max);

export const schematUstawienSystemu = z.object({
  /** Co ile dni ponownie sprawdzać ten sam link do dokumentu producenta. null = kontrola linków wyłączona. */
  linkiCoIleDni: calk(1, 365).nullable(),
  /** Limit czasu jednego sprawdzenia linku (sekundy). */
  linkiLimitCzasuSek: calk(2, 60),
  /** Ile linków najwyżej w jednym przebiegu (przebieg co godzinę – reszta w kolejnych). */
  linkiNaPrzebieg: calk(1, 1000),
  /** Cena starsza niż tyle dni trafia do weryfikacji. null = nie sprawdzaj. */
  cenyMaksWiekDni: calk(1, 3650).nullable(),
  /** Porównanie z listą ZUM – działa dopiero po wskazaniu źródła przez właściciela (adapter). */
  zumWlaczone: z.boolean(),
  /** Co ile dni porównywać z listą ZUM. */
  zumCoIleDni: calk(1, 365),
  /** Adres e-mail alertów. Pusty = EMAIL_AWARYJNY ze środowiska. */
  alertEmail: z.union([z.literal(""), z.email("Niepoprawny adres e-mail.")]),
  /** Alert, gdy najnowsza kopia bazy jest starsza (godziny). */
  kopiaMaksWiekGodz: calk(1, 24 * 31),
  /** Alert, gdy ostatni udany test odtworzenia jest starszy (dni). */
  testOdtworzeniaMaksWiekDni: calk(1, 365),
  /** Alert, gdy wysyłka czeka w kolejce dłużej (minuty). */
  kolejkaMaksWiekMin: calk(1, 24 * 60),
  /** Ponowienie trwającego alertu po tylu godzinach. */
  alertPonowienieGodz: calk(1, 24 * 7),
});
export type UstawieniaSystemu = z.infer<typeof schematUstawienSystemu>;

export const domyslneUstawieniaSystemu: UstawieniaSystemu = {
  linkiCoIleDni: 7,
  linkiLimitCzasuSek: 10,
  linkiNaPrzebieg: 100,
  cenyMaksWiekDni: null,
  zumWlaczone: false,
  zumCoIleDni: 7,
  alertEmail: "",
  kopiaMaksWiekGodz: 26,
  testOdtworzeniaMaksWiekDni: 8,
  kolejkaMaksWiekMin: 30,
  alertPonowienieGodz: 6,
};

/** Odczyt z bazy: brakujące lub niepoprawne pola → wartości domyślne (stary zapis nie psuje kontroli). */
export function scalUstawieniaSystemu(zapis: unknown): UstawieniaSystemu {
  const wynik = { ...domyslneUstawieniaSystemu } as Record<string, unknown>;
  if (zapis && typeof zapis === "object") {
    for (const [k, v] of Object.entries(zapis as Record<string, unknown>)) {
      if (!(k in domyslneUstawieniaSystemu)) continue;
      const pole = schematUstawienSystemu.shape[k as keyof UstawieniaSystemu];
      if (pole.safeParse(v).success) wynik[k] = v;
    }
  }
  return wynik as UstawieniaSystemu;
}

export function sprawdzUstawieniaSystemu(v: unknown): { ok: true; wartosc: UstawieniaSystemu } | { ok: false; blad: string } {
  const r = schematUstawienSystemu.safeParse(v);
  if (r.success) return { ok: true, wartosc: r.data };
  const p = r.error.issues[0];
  return { ok: false, blad: `${p.path.join(".") || "ustawienia"}: ${p.message}` };
}

/** Stan ostatnich przebiegów kontroli (zapis w Konfiguracja). */
export interface StanKontroli {
  linki?: { kiedy: string; sprawdzono: number; bledy: number } | null;
  ceny?: { kiedy: string; wiekowe: number } | null;
  zum?: { kiedy: string; rozbieznosci: number | null; uwaga?: string } | null;
}
