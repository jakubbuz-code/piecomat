/**
 * Historia ceny w sklepach partnerskich (najniższa aktualna cena dnia). Czyste funkcje – bez bazy.
 * Pokazujemy tylko to, co zapisaliśmy: brak zapisów = „historię zbieramy od …”, niczego nie dopowiadamy.
 */
import { podsumuj, type OfertaPubliczna } from "./oferty";

export interface PunktHistorii { dzien: Date; najnizsza: number; liczbaSklepow: number; demo: boolean }

/** Dzień (UTC, północ) – klucz zapisu historii. */
export const dzienUTC = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Zapis dnia dla jednego produktu z jego ofert; null, gdy brak aktualnych ofert (nie zapisujemy „zera”). */
export function punktDnia(oferty: OfertaPubliczna[], teraz: Date = new Date()): PunktHistorii | null {
  const p = podsumuj(oferty, teraz);
  return p ? { dzien: dzienUTC(teraz), najnizsza: p.od, liczbaSklepow: p.liczba, demo: p.demo } : null;
}

export interface PodsumowanieHistorii {
  punkty: PunktHistorii[];
  od: Date;
  min: number;
  max: number;
  /** Zmiana ostatniego zapisu względem pierwszego w oknie (zł); null przy jednym punkcie. */
  zmiana: number | null;
  demo: boolean;
}

/** Punkty od najstarszego; okno w dniach liczone od `teraz`. */
export function podsumujHistorie(punkty: PunktHistorii[], dni = 90, teraz: Date = new Date()): PodsumowanieHistorii | null {
  const granica = dzienUTC(teraz).getTime() - dni * 86400_000;
  const p = punkty.filter((x) => x.dzien.getTime() >= granica).sort((a, b) => a.dzien.getTime() - b.dzien.getTime());
  if (!p.length) return null;
  const ceny = p.map((x) => x.najnizsza);
  return {
    punkty: p, od: p[0].dzien, min: Math.min(...ceny), max: Math.max(...ceny),
    zmiana: p.length > 1 ? p[p.length - 1].najnizsza - p[0].najnizsza : null,
    demo: p.some((x) => x.demo),
  };
}

/**
 * Historia POKAZOWA (demo = true) do podglądu wykresu: 30 dni wokół ceny pokazowej, bez losowości
 * (stały wzór). Nie są to ceny żadnego sklepu.
 */
export function historiaPokazowa(cenaOd: number, teraz: Date = new Date(), dni = 30): PunktHistorii[] {
  const wzor = [1.04, 1.04, 1.03, 1.03, 1.03, 1.02, 1.02, 1.02, 1.02, 1.01, 1.01, 1.01, 1.03, 1.03, 1.02, 1.02, 1.0, 1.0, 1.0, 1.0, 0.99, 0.99, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0];
  const dzis = dzienUTC(teraz).getTime();
  return Array.from({ length: dni }, (_, i) => ({
    dzien: new Date(dzis - (dni - 1 - i) * 86400_000),
    najnizsza: Math.round((cenaOd * wzor[i % wzor.length]) / 10) * 10,
    liczbaSklepow: 3,
    demo: true,
  }));
}
