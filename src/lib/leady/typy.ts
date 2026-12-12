/** Rodzaj zapytania (formularz: pole „typ”): wycena montażu, prośba o oględziny, sprawdzenie posiadanej oferty. */
export const TYPY_ZAPYTANIA = ["wycena", "ogledziny", "sprawdzenie_oferty"] as const;
export type TypZapytaniaLeada = (typeof TYPY_ZAPYTANIA)[number];

/** Wycena w leadzie: migawka zestawu z chwili wysłania. Brak danych = null + powód w `doWeryfikacji`. */
export interface WycenaLeada {
  sumaBrutto: number | null;
  cennik: string | null;
  /** false = zestaw niekompletny (brak schematu, stawek albo urządzenia) – suma null, instalator wycenia sam. */
  kompletny?: boolean;
  doWeryfikacji?: string[];
  kominDoSprawdzenia?: string[];
}

/** Szacunek dotacji z silnika w chwili wysłania (bez dochodu klienta – ten nie opuszcza przeglądarki). */
export interface DotacjaLeada { program: string; status: string; kwota: number | null; powod: string; poziom: string | null; wersjaReguly: number | null; demo: boolean }

/** Moc z doboru (null = do weryfikacji; wtedy ewentualnie przedział wskaźnikowy). */
export interface MocLeada { kw: number | null; zakresKw: [number, number] | null; doWeryfikacji: boolean }

/**
 * Format leada Piecomatu, wersja 1 – PEŁNY, z danymi kontaktowymi klienta. Instalator dostaje go dopiero po przyjęciu
 * zapytania (zdarzenie „zapytanie.przyjete”, po pobraniu opłaty z portfela). Wcześniej – tylko PodgladLeadaV1.
 */
export interface LeadV1 {
  wersja: 1;
  zdarzenie?: "zapytanie.przyjete";
  numer: string;
  utworzono: string;
  typZapytania?: TypZapytaniaLeada;
  klient: { imie: string; telefon: string; email: string | null };
  lokalizacja: { kodPocztowy: string; wojewodztwo: string | null; powiat: string | null; gmina: string | null };
  dom: Record<string, unknown>;
  wynikDoboru: Record<string, unknown> | null;
  moc?: MocLeada;
  zestaw: { kategoria: string | null; produkt: string | null; wersja: string | null } | null;
  bom: unknown[] | null;
  wycena: WycenaLeada | null;
  dotacja?: DotacjaLeada | null;
  termin: string | null;
  /** Opis od klienta i kwota posiadanej oferty („sprawdzenie oferty”) – tylko w pełnym leadzie. */
  wiadomosc?: string | null;
  kwotaOfertyBrutto?: number | null;
  zgody: { rodzaj: string; udzielona: boolean; wersjaTresci: number; kiedy: string }[];
  zrodlo: Record<string, string>;
}

/**
 * Zanonimizowany podgląd leada (wersja 1) – wysyłany przy przydziale (webhook, e-mail, API przed przyjęciem).
 * BEZ danych kontaktowych i dokładnego adresu: bez imienia, telefonu, e-maila, kodu pocztowego, opisu klienta,
 * zgód i źródła. Wystarcza do decyzji „przyjmuję / odrzucam”.
 */
export interface PodgladLeadaV1 {
  wersja: 1;
  zdarzenie: "zapytanie.przydzielone";
  numer: string;
  utworzono: string;
  typZapytania: TypZapytaniaLeada;
  klient: null;
  lokalizacja: { wojewodztwo: string | null; powiat: string | null; gmina: string | null };
  dom: Record<string, unknown>;
  moc: MocLeada;
  zestaw: { kategoria: string | null; produkt: string | null; wersja: string | null } | null;
  bom: unknown[] | null;
  wycena: WycenaLeada | null;
  dotacja: DotacjaLeada | null;
  termin: string | null;
  /** Czy klient podał kwotę posiadanej oferty (sama kwota – po przyjęciu). */
  maOferteDoSprawdzenia: boolean;
}

/** To, co wysyła kanał: pełny lead (Piecomat CRM, instalator po przyjęciu) albo podgląd (instalator przed przyjęciem). */
export type KomunikatLeada = LeadV1 | PodgladLeadaV1;

export type StatusDostarczenia = "W_KOLEJCE" | "DOSTARCZONE" | "BLAD" | "PONAWIANE" | "MAIL_AWARYJNY";

export interface Dostarczenie {
  id: string;
  zapytanieId: string;
  kanal: string;
  cel: string | null;
  status: StatusDostarczenia;
  proby: number;
  kluczIdempotencji: string;
  odpowiedz: string | null;
  czasMs: number | null;
  nastepnaProba: Date | null;
}

export interface NoweZapytanie {
  imie: string;
  telefon: string;
  email: string | null;
  kodPocztowy: string;
  wojewodztwo: string | null;
  powiat: string | null;
  gmina: string | null;
  kategoria: string | null;
  produktSlug: string | null;
  wersja: string | null;
  termin: string | null;
  daneDomu: Record<string, unknown>;
  wynikDoboru: Record<string, unknown> | null;
  bom: unknown[] | null;
  wycena: WycenaLeada | null;
  zrodlo: Record<string, string>;
  zgody: { rodzaj: string; udzielona: boolean; wersjaTresci: number }[];
  ip: string | null;
  ryzyko?: { punkty: number; powody: string[]; decyzja: string } | null;
  typZapytania?: TypZapytaniaLeada;
  mocKw?: number | null;
  dotacja?: DotacjaLeada | null;
  wiadomosc?: string | null;
  kwotaOfertyBrutto?: number | null;
  przebiegLejka?: string | null;
  atrybucja?: Record<string, string> | null;
}

export interface ZapisaneZapytanie extends NoweZapytanie {
  id: string;
  numer: string;
  status: string;
  instalatorId: string | null;
  utworzono: Date;
}

/** Abstrakcja magazynu – implementacja Prisma w produkcji, w pamięci w testach. */
export interface Magazyn {
  znajdzDuplikat(telefon: string, od: Date): Promise<ZapisaneZapytanie | null>;
  nastepnyNumer(rok: number): Promise<string>;
  utworzZapytanie(z: NoweZapytanie & { numer: string; status: string; instalatorId: string | null }): Promise<ZapisaneZapytanie>;
  pobierzZapytanie(id: string): Promise<ZapisaneZapytanie | null>;
  ustawStatus(id: string, status: string): Promise<void>;
  utworzDostarczenie(d: Omit<Dostarczenie, "id" | "proby" | "odpowiedz" | "czasMs" | "nastepnaProba" | "status">): Promise<Dostarczenie>;
  zaktualizujDostarczenie(id: string, zmiany: Partial<Dostarczenie>): Promise<Dostarczenie>;
  doWyslania(teraz: Date, limit: number): Promise<Dostarczenie[]>;
}

export interface WynikKanalu { ok: boolean; odpowiedz: string; czasMs: number }

export interface Kanal {
  nazwa: string;
  wyslij(lead: KomunikatLeada, kontekst: { kluczIdempotencji: string; cel: string | null }): Promise<WynikKanalu>;
}

/** Zdarzenie dla CRM (wersja 1): zmiany zamówień i płatności klienta (etap 15). */
export interface ZdarzenieCrmV1 {
  wersja: 1;
  rodzaj: string; // zamowienie.status | zamowienie.platnosc | zamowienie.zwrot
  kiedy: string;
  zapytanie: string | null; // numer zapytania
  zamowienie: { numer: string; status: string; kwotaBruttoGrosze: number; oplaconoGrosze: number } | null;
  szczegoly: Record<string, unknown>;
}

/** Łącznik CRM dla zdarzeń (ten sam moduł co leady; prawdziwe łączniki – po weryfikacji API CRM). */
export interface KanalZdarzen {
  nazwa: string;
  wyslij(z: ZdarzenieCrmV1, kontekst: { kluczIdempotencji: string }): Promise<WynikKanalu>;
}
