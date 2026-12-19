/**
 * Statystyki połączeń centralki do raportów (15j → 15a/15h). Czyste funkcje.
 * Czas do pierwszego kontaktu = od przyjęcia zapytania do pierwszego połączenia instalatora przez centralkę.
 */

export interface PolaczenieDoStatystyk {
  instalatorId: string;
  zapytanieId: string;
  rozpoczeto: Date;
  odebrane: boolean;
  czasSekund: number | null;
}

export interface ZapytanieDoStatystyk {
  instalatorId: string | null;
  przyjeto: Date | null;
  pierwszyKontakt: Date | null;
}

export interface StatystykaPolaczen {
  instalatorId: string;
  polaczenia: number;
  odebrane: number;
  odsetekOdebranych: number | null;
  lacznieSekund: number;
  zapytaniaZKontaktem: number;
  medianaDoKontaktuMin: number | null;
}

const mediana = (l: number[]) => {
  if (!l.length) return null;
  const s = [...l].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Minuty od przyjęcia do pierwszego kontaktu; null, gdy brak którejś daty albo kontakt przed przyjęciem (dane niespójne). */
export function minutyDoKontaktu(z: ZapytanieDoStatystyk): number | null {
  if (!z.przyjeto || !z.pierwszyKontakt) return null;
  const m = (z.pierwszyKontakt.getTime() - z.przyjeto.getTime()) / 60_000;
  return m < 0 ? null : m;
}

export function statystykiPolaczen(polaczenia: PolaczenieDoStatystyk[], zapytania: ZapytanieDoStatystyk[]): StatystykaPolaczen[] {
  const ids = new Set([...polaczenia.map((p) => p.instalatorId), ...zapytania.filter((z) => z.pierwszyKontakt && z.instalatorId).map((z) => z.instalatorId!)]);
  return [...ids].map((instalatorId) => {
    const l = polaczenia.filter((p) => p.instalatorId === instalatorId);
    const odebrane = l.filter((p) => p.odebrane).length;
    const czasy = zapytania.filter((z) => z.instalatorId === instalatorId).map(minutyDoKontaktu).filter((m): m is number => m != null);
    const m = mediana(czasy);
    return {
      instalatorId, polaczenia: l.length, odebrane,
      odsetekOdebranych: l.length ? Math.round((odebrane / l.length) * 100) : null,
      lacznieSekund: l.reduce((a, p) => a + (p.czasSekund ?? 0), 0),
      zapytaniaZKontaktem: czasy.length,
      medianaDoKontaktuMin: m == null ? null : Math.round(m),
    };
  }).sort((a, b) => b.polaczenia - a.polaczenia);
}
