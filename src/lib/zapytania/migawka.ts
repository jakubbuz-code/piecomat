import type { WynikDoboru } from "@/lib/dobor";
import type { DotacjaLeada, WycenaLeada } from "@/lib/leady/typy";
import type { PozycjaBom, Zestaw } from "@/lib/zestawy";
import { PROGRAM, type SzacunekDotacji } from "@/lib/dotacje/reguly";

/**
 * Migawka wartości leada (AUD-025, 12.12): w chwili wysłania zapytania zapisujemy to, co klient widział w wyniku –
 * moc, zestaw (BOM), wycenę z cennikiem, szacunek dotacji. Nic nie jest dopowiadane: czego silnik nie policzył,
 * zostaje null z powodem „do weryfikacji”. Funkcja czysta (testy bez bazy); dane z bazy podaje migawkaZParametrow.
 */
export interface MigawkaZapytania {
  kategoria: string | null;
  produktSlug: string | null;
  wynikDoboru: Record<string, unknown> | null;
  mocKw: number | null;
  bom: PozycjaBom[] | null;
  wycena: WycenaLeada;
  dotacja: DotacjaLeada | null;
}

export const POWOD_BEZ_MOCY = "Moc do weryfikacji – instalator dobierze zestaw po rozmowie lub oględzinach.";
export const POWOD_BEZ_URZADZENIA = "Brak urządzenia o wymaganej mocy w tej wersji w bazie – zestaw przygotuje instalator.";
export const POWOD_WYBRANY_PRODUKT = "Klient wskazał urządzenie bez kompletu danych domu – osprzęt i montaż do weryfikacji przez instalatora.";
export const POWOD_BEZ_ZESTAWU = "Klient nie wybrał zestawu – konfiguracja do ustalenia z instalatorem.";

export const dotacjaZSzacunku = (s: SzacunekDotacji): DotacjaLeada => ({
  program: PROGRAM, status: s.status, kwota: s.kwota, powod: s.powod, poziom: s.poziom, wersjaReguly: s.wersja, demo: s.demo,
});

type ProduktMigawki = { slug: string; producent: string; model: string; kategoria: string; cenaBrutto: number | null; demo: boolean };

export function zbudujMigawke(a: {
  /** Wynik doboru – tylko gdy klient podał dane domu (inaczej null). */
  wynik: WynikDoboru | null;
  /** Zestaw z silnika dla kategorii wybranej przez klienta (null = brak). */
  zestaw: Zestaw | null;
  /** Kategoria wybrana przez klienta (parametr „kat”); bez niej nie przypisujemy rekomendacji silnika. */
  kategoria: string | null;
  /** Urządzenie wskazane przez klienta (parametr „produkt”), jeśli istnieje w katalogu. */
  produkt: ProduktMigawki | null;
}): MigawkaZapytania {
  const mocKw = a.wynik?.mocKw ?? null;
  const wynikDoboru = a.wynik ? (a.wynik as unknown as Record<string, unknown>) : null;
  const zgodny = a.zestaw && (!a.produkt || a.produkt.slug === a.zestaw.produkt.slug) ? a.zestaw : null;
  if (zgodny) {
    return {
      kategoria: zgodny.produkt.kategoria, produktSlug: zgodny.produkt.slug, wynikDoboru, mocKw,
      bom: zgodny.bom,
      wycena: { sumaBrutto: zgodny.suma, cennik: zgodny.cennikMontazu, kompletny: zgodny.kompletny, doWeryfikacji: zgodny.doWeryfikacji, kominDoSprawdzenia: zgodny.kominDoSprawdzenia },
      dotacja: dotacjaZSzacunku(zgodny.szacunekDotacji),
    };
  }
  if (a.produkt) {
    const p = a.produkt;
    return {
      kategoria: p.kategoria, produktSlug: p.slug, wynikDoboru, mocKw,
      bom: [{ nazwa: `${p.producent} ${p.model}`, ilosc: 1, jednostka: "szt.", cena: p.cenaBrutto, rodzaj: "urzadzenie", demo: p.demo, slug: p.slug }],
      wycena: { sumaBrutto: null, cennik: null, kompletny: false, doWeryfikacji: [POWOD_WYBRANY_PRODUKT] },
      dotacja: null,
    };
  }
  const powod = !a.kategoria ? POWOD_BEZ_ZESTAWU : mocKw == null ? POWOD_BEZ_MOCY : POWOD_BEZ_URZADZENIA;
  return { kategoria: a.kategoria, produktSlug: null, wynikDoboru, mocKw, bom: null, wycena: { sumaBrutto: null, cennik: null, kompletny: false, doWeryfikacji: [powod] }, dotacja: null };
}
