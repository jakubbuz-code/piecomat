/**
 * Oferty dodatkowe (15f) – reguły wyświetlania. Czyste funkcje. Pokazujemy je po wyniku doboru jako osobny blok;
 * nie są importowane przez dobór, ranking ani przydział (test: reklamy/niezaleznosc.test.ts).
 */

export interface RegulaOferty {
  aktywna: boolean;
  /** Kategorie doboru, przy których pokazujemy ofertę. */
  pokazPrzyKategoriach: string[];
  /** Pokazuj także przy braku ocieplenia domu. */
  pokazGdyBrakOcieplenia: boolean;
}

export interface KontekstOferty {
  kategoria: string | null;
  ocieplenie: string | null;
}

/**
 * Oferta pasuje, gdy jest aktywna oraz: kategoria doboru jest na liście reguły ALBO reguła „brak ocieplenia” i dom bez ocieplenia.
 * Reguła bez kategorii i bez warunku ocieplenia = pokazywana przy każdym wyniku.
 */
export function ofertaPasuje(r: RegulaOferty, c: KontekstOferty): boolean {
  if (!r.aktywna) return false;
  const bezRegul = r.pokazPrzyKategoriach.length === 0 && !r.pokazGdyBrakOcieplenia;
  if (bezRegul) return true;
  if (c.kategoria && r.pokazPrzyKategoriach.includes(c.kategoria)) return true;
  return r.pokazGdyBrakOcieplenia && c.ocieplenie === "brak";
}

export const ofertyDlaWyniku = <T extends RegulaOferty & { kolejnosc: number }>(lista: T[], c: KontekstOferty): T[] =>
  lista.filter((o) => ofertaPasuje(o, c)).sort((a, b) => a.kolejnosc - b.kolejnosc);

/** Treść zgody na przekazanie danych partnerowi (wersja 1). */
export const WERSJA_ZGODY_OFERTY = 1;
export const trescZgodyOferty = (partner: string | null, oferta: string) =>
  `Zgadzam się na przekazanie moich danych (imię, telefon, e-mail, kod pocztowy) partnerowi ${partner ?? "Piecomatu"} w celu przedstawienia oferty „${oferta}”. Zgodę mogę wycofać w każdej chwili.`;
