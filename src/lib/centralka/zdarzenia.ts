import { z } from "zod";

/**
 * Zdarzenia statusu połączenia od operatora (webhook) i reguły zmiany stanu – czyste funkcje, testowane bez bazy.
 * Stan połączenia zmienia się tylko „do przodu”: powtórzone albo spóźnione zdarzenie nie cofa statusu.
 */

export type StatusPolaczenia = "ZAINICJOWANE" | "DZWONI" | "ODEBRANE" | "NIEODEBRANE" | "ZAJETE" | "BLAD" | "ZAKONCZONE";
export const KONCOWE: StatusPolaczenia[] = ["NIEODEBRANE", "ZAJETE", "BLAD", "ZAKONCZONE"];

const RANGA: Record<StatusPolaczenia, number> = { ZAINICJOWANE: 0, DZWONI: 1, ODEBRANE: 2, NIEODEBRANE: 3, ZAJETE: 3, BLAD: 3, ZAKONCZONE: 3 };

export const ETYKIETY_POLACZENIA: Record<StatusPolaczenia, string> = {
  ZAINICJOWANE: "zlecone", DZWONI: "dzwoni", ODEBRANE: "w trakcie rozmowy", NIEODEBRANE: "nieodebrane",
  ZAJETE: "zajęte", BLAD: "błąd połączenia", ZAKONCZONE: "zakończone",
};

/** Maksymalny czas jednego połączenia przyjmowany z webhooka (doba) – granica walidacji, nie parametr biznesowy. */
const MAKS_SEKUND = 86_400;

const data = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

export const schematZdarzenia = z.object({
  idPolaczenia: z.string().min(3).max(120).regex(/^[A-Za-z0-9._:-]+$/),
  status: z.enum(["DZWONI", "ODEBRANE", "NIEODEBRANE", "ZAJETE", "BLAD", "ZAKONCZONE"]),
  kiedy: data,
  czasSekund: z.number().int().min(0).max(MAKS_SEKUND).optional(),
  /** Połączenie przychodzące na numer pośredniczący (klient oddzwania) – tworzy nowy wpis. */
  numerPosredniczacy: z.string().regex(/^\+48\d{9}$/).optional(),
  /** Połączenia pomostowe: adres nagrania u operatora (https) albo znacznik atrapy – zwykle w zdarzeniu ZAKONCZONE. */
  nagranieUrl: z.string().max(500).refine((u) => /^https:\/\/[^\s]+$/.test(u) || /^atrapa:nagranie\/[A-Za-z0-9._:-]+$/.test(u), "Nagranie: adres https.").optional(),
}).strict();

export type ZdarzenieOperatora = z.infer<typeof schematZdarzenia>;

export interface StanPolaczenia {
  status: StatusPolaczenia;
  odebrane: boolean;
  odebrano: Date | null;
  zakonczono: Date | null;
  czasSekund: number | null;
}

/** Nowy stan po zdarzeniu albo null, gdy zdarzenie nic nie zmienia (powtórzenie, spóźnione, po zakończeniu). */
export function zastosujZdarzenie(s: StanPolaczenia, e: Pick<ZdarzenieOperatora, "status" | "kiedy" | "czasSekund">): StanPolaczenia | null {
  if (RANGA[e.status] <= RANGA[s.status]) return null;
  const n: StanPolaczenia = { ...s, status: e.status };
  if (e.status === "ODEBRANE") { n.odebrane = true; n.odebrano = e.kiedy; }
  if (KONCOWE.includes(e.status)) {
    n.zakonczono = e.kiedy;
    // Zakończenie bez wcześniejszego „ODEBRANE”: odebrane tylko, gdy operator podał niezerowy czas rozmowy.
    if (e.status === "ZAKONCZONE" && !n.odebrane && (e.czasSekund ?? 0) > 0) n.odebrane = true;
    n.czasSekund = n.odebrane ? (e.czasSekund ?? (n.odebrano ? Math.max(0, Math.round((e.kiedy.getTime() - n.odebrano.getTime()) / 1000)) : 0)) : 0;
  }
  return n;
}

/** Czas rozmowy do wyświetlenia: 125 → „2 min 05 s”. */
export function czasRozmowy(sek: number | null): string {
  if (sek == null) return "—";
  const m = Math.floor(sek / 60), s = sek % 60;
  return m ? `${m} min ${String(s).padStart(2, "0")} s` : `${s} s`;
}
