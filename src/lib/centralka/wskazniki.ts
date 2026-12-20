/**
 * Wskaźniki wiarygodności instalatora w trybie połączeń pomostowych (panel nadzoru i panel instalatora). Czyste funkcje.
 * Podstawa: przydziały zakończone wynikiem (spotkanie / stracony / wygasły), próby połączeń z panelu, sprzeczności
 * stwierdzone przez nadzór i odpowiedzi klientów na pytanie „Czy instalator był?”.
 * Potwierdzenia klientów (SMS/e-mail po wyniku kontaktu): odsetek potwierdzonych spotkań, spory, podejrzenia obejścia.
 */

import { wskaznikiPotwierdzen, type PotwierdzenieDoWskaznikow, type WskaznikiPotwierdzen } from "./potwierdzenie";

export interface PrzydzialDoWskaznikow { id: string; instalatorId: string; przydzielono: Date; wynik: string }
export interface PolaczenieDoWskaznikow { instalatorId: string; przydzialId: string | null; rozpoczeto: Date; kierunek: string }
export interface WynikDoWskaznikow { instalatorId: string; wynik: "SPOTKANIE_UMOWIONE" | "KONTAKT_STRACONY"; wizytaPotwierdzona: boolean | null }

export interface Wskazniki extends WskaznikiPotwierdzen {
  instalatorId: string;
  /** Przydziały zakończone (spotkanie, stracony, wygasły) – mianownik odsetków. */
  zakonczone: number;
  spotkania: number;
  odsetekSpotkan: number | null;
  straconych: number;
  odsetekStraconych: number | null;
  wygaslych: number;
  /** Średni czas od przydziału do pierwszej próby połączenia [min]; null = brak prób. */
  sredniCzasDoPierwszejProbyMin: number | null;
  /** Średnia liczba prób (połączeń z panelu) na przydział, w którym była co najmniej jedna próba albo wynik. */
  sredniaProb: number | null;
  sprzecznosci: number;
  wizytyPotwierdzone: number;
  wizytyZaprzeczone: number;
  /** Odsetek potwierdzeń wśród odpowiedzi klientów. */
  odsetekPotwierdzen: number | null;
}

const proc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const srednia = (l: number[]) => (l.length ? Math.round((l.reduce((a, x) => a + x, 0) / l.length) * 10) / 10 : null);

export function wskaznikiWiarygodnosci(
  przydzialy: PrzydzialDoWskaznikow[],
  polaczenia: PolaczenieDoWskaznikow[],
  wyniki: WynikDoWskaznikow[],
  sprzecznosci: { instalatorId: string }[],
  potwierdzenia: PotwierdzenieDoWskaznikow[] = [],
): Wskazniki[] {
  const ids = new Set([...przydzialy.map((p) => p.instalatorId), ...wyniki.map((w) => w.instalatorId), ...sprzecznosci.map((s) => s.instalatorId), ...potwierdzenia.map((p) => p.instalatorId)]);
  return [...ids].map((instalatorId) => {
    const prz = przydzialy.filter((p) => p.instalatorId === instalatorId);
    const spotkania = prz.filter((p) => p.wynik === "SPOTKANIE").length;
    const straconych = prz.filter((p) => p.wynik === "STRACONY").length;
    const wygaslych = prz.filter((p) => p.wynik === "WYGASLY").length;
    const zakonczone = spotkania + straconych + wygaslych;
    const proby = polaczenia.filter((p) => p.instalatorId === instalatorId && p.kierunek === "z_panelu" && p.przydzialId);
    const czasy: number[] = [];
    const liczby: number[] = [];
    for (const p of prz) {
      const l = proby.filter((x) => x.przydzialId === p.id);
      if (l.length) {
        const pierwsza = Math.min(...l.map((x) => x.rozpoczeto.getTime()));
        czasy.push(Math.max(0, (pierwsza - p.przydzielono.getTime()) / 60_000));
      }
      if (l.length || ["SPOTKANIE", "STRACONY", "WYGASLY"].includes(p.wynik)) liczby.push(l.length);
    }
    const w = wyniki.filter((x) => x.instalatorId === instalatorId && x.wynik === "SPOTKANIE_UMOWIONE");
    const tak = w.filter((x) => x.wizytaPotwierdzona === true).length;
    const nie = w.filter((x) => x.wizytaPotwierdzona === false).length;
    const sr = srednia(czasy);
    return {
      instalatorId, zakonczone, spotkania, odsetekSpotkan: proc(spotkania, zakonczone), straconych, odsetekStraconych: proc(straconych, zakonczone), wygaslych,
      sredniCzasDoPierwszejProbyMin: sr == null ? null : Math.round(sr),
      sredniaProb: srednia(liczby),
      sprzecznosci: sprzecznosci.filter((s) => s.instalatorId === instalatorId).length,
      wizytyPotwierdzone: tak, wizytyZaprzeczone: nie, odsetekPotwierdzen: proc(tak, tak + nie),
      ...wskaznikiPotwierdzen(potwierdzenia, instalatorId),
    };
  }).sort((a, b) => b.zakonczone - a.zakonczone);
}
