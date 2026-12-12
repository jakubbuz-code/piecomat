/**
 * „Gdzie kupić” – logika bez bazy: które oferty pokazać, w jakiej kolejności i jak je opisać.
 * Kolejność wyłącznie po cenie (nigdy po prowizji partnera). Nieaktualne i niedostępne oferty znikają.
 * Moduł afiliacyjny jest odrębny od leadów instalacyjnych – nic tu nie dotyczy zapytań ani instalatorów.
 */

export type Dostepnosc = "DOSTEPNY" | "DO_3_DNI" | "DO_TYGODNIA" | "POWYZEJ_TYGODNIA" | "NA_ZAMOWIENIE" | "NIEDOSTEPNY" | "BRAK_INFORMACJI";

export interface OfertaPubliczna {
  id: string;
  sklep: string;
  cenaBrutto: number;
  /** null = sklep nie podał kosztu dostawy */
  kosztDostawy: number | null;
  dostawaOpis: string | null;
  dostepnosc: Dostepnosc;
  aktualizacja: Date;
  /** po ilu godzinach od aktualizacji oferta znika (ustawienie źródła) */
  waznoscGodzin: number;
  demo: boolean;
}

/** „od X zł w N sklepach”; aktualizacja = najstarsza data potwierdzenia wśród pokazanych ofert (uczciwe „ceny z dnia”). */
export interface PodsumowanieOfert { od: number; liczba: number; demo: boolean; aktualizacja: Date }

/**
 * Domyślna ważność oferty: po tylu godzinach bez potwierdzenia przez sklep (import feedu) oferta znika ze strony.
 * Ustawiana osobno dla każdego źródła w panelu; to tylko wartość startowa nowego źródła.
 * DO DECYZJI KUBY: 72 h przyjęte roboczo (feedy zwykle odświeżane co dobę; 3 dni zapasu na awarię importu).
 */
export const DOMYSLNA_WAZNOSC_GODZIN = 72;

/** Ile ofert pokazujemy od razu (reszta po rozwinięciu). Ustalenie z właścicielem: 3 źródła ceny. */
export const OFERT_NA_START = 3;

export const etykietaDostepnosci: Record<Dostepnosc, string> = {
  DOSTEPNY: "wysyłka w 24 h",
  DO_3_DNI: "wysyłka do 3 dni",
  DO_TYGODNIA: "wysyłka do tygodnia",
  POWYZEJ_TYGODNIA: "wysyłka powyżej tygodnia",
  NA_ZAMOWIENIE: "na zamówienie",
  NIEDOSTEPNY: "niedostępny",
  BRAK_INFORMACJI: "dostępność w sklepie",
};

/** Oferta jest aktualna, gdy sklep potwierdził ją w oknie ważności źródła i towar nie jest oznaczony jako niedostępny. */
export function czyAktualna(o: Pick<OfertaPubliczna, "aktualizacja" | "waznoscGodzin" | "dostepnosc">, teraz: Date = new Date()): boolean {
  if (o.dostepnosc === "NIEDOSTEPNY") return false;
  const wiek = teraz.getTime() - o.aktualizacja.getTime();
  return wiek >= -5 * 60_000 && wiek <= o.waznoscGodzin * 3600_000;
}

/** Aktualne oferty, od najtańszej. Przy równej cenie: znana i niższa dostawa, potem nazwa sklepu (stabilnie). */
export function ofertyDoPokazania<T extends OfertaPubliczna>(oferty: T[], teraz: Date = new Date()): T[] {
  return oferty
    .filter((o) => czyAktualna(o, teraz))
    .sort((a, b) => a.cenaBrutto - b.cenaBrutto || (a.kosztDostawy ?? Infinity) - (b.kosztDostawy ?? Infinity) || a.sklep.localeCompare(b.sklep, "pl"));
}

/** „od X zł w N sklepach” – null, gdy brak aktualnych ofert. Liczy sklepy, nie oferty (sklep z dwiema ofertami = 1). */
export function podsumuj(oferty: OfertaPubliczna[], teraz: Date = new Date()): PodsumowanieOfert | null {
  const ok = ofertyDoPokazania(oferty, teraz);
  if (!ok.length) return null;
  return { od: ok[0].cenaBrutto, liczba: new Set(ok.map((o) => o.sklep)).size, demo: ok.some((o) => o.demo), aktualizacja: najstarszaAktualizacja(ok)! };
}

/** Polska odmiana: 1 sklepie, 2–4 sklepach, 5 sklepach… (miejscownik ma jedną formę mnogą). */
export const wSklepach = (n: number) => `w ${n} ${n === 1 ? "sklepie" : "sklepach"}`;

/** „1 ofertę”, „2 oferty”, „5 ofert”, „22 oferty”, „12 ofert”. */
export function ofert(n: number): string {
  if (n === 1) return "1 ofertę";
  const d = n % 10, s = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (s < 12 || s > 14) ? "oferty" : "ofert"}`;
}

/** Najstarsza aktualizacja wśród pokazanych ofert – podpis „ceny z dnia …” nie może sugerować świeższych danych niż są. */
export const najstarszaAktualizacja = (oferty: Pick<OfertaPubliczna, "aktualizacja">[]): Date | null =>
  oferty.length ? new Date(Math.min(...oferty.map((o) => o.aktualizacja.getTime()))) : null;

/** Miejsce kliknięcia (do statystyk). Inne wartości są odrzucane. */
export const MIEJSCA = ["karta", "lista", "dobor", "pasek"] as const;
export type Miejsce = (typeof MIEJSCA)[number];
export const miejsceZParametru = (v: string | null): Miejsce | null => (MIEJSCA as readonly string[]).includes(v ?? "") ? (v as Miejsce) : null;
export const linkPrzejscia = (id: string, miejsce: Miejsce) => `/idz/${id}?z=${miejsce}`;
