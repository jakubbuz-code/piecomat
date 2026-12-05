/** Format leada Piecomatu, wersja 1 (wysyłany do webhooków instalatorów i łączników CRM). */
export interface LeadV1 {
  wersja: 1;
  numer: string;
  utworzono: string;
  klient: { imie: string; telefon: string; email: string | null };
  lokalizacja: { kodPocztowy: string; wojewodztwo: string | null; powiat: string | null; gmina: string | null };
  dom: Record<string, unknown>;
  wynikDoboru: Record<string, unknown> | null;
  zestaw: { kategoria: string | null; produkt: string | null; wersja: string | null } | null;
  bom: unknown[] | null;
  wycena: { sumaBrutto: number | null; cennik: string | null } | null;
  termin: string | null;
  zgody: { rodzaj: string; udzielona: boolean; wersjaTresci: number; kiedy: string }[];
  zrodlo: Record<string, string>;
}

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
  wycena: { sumaBrutto: number | null; cennik: string | null } | null;
  zrodlo: Record<string, string>;
  zgody: { rodzaj: string; udzielona: boolean; wersjaTresci: number }[];
  ip: string | null;
  ryzyko?: { punkty: number; powody: string[]; decyzja: string } | null;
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
  wyslij(lead: LeadV1, kontekst: { kluczIdempotencji: string; cel: string | null }): Promise<WynikKanalu>;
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
