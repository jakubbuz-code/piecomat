export type TakNie = "tak" | "nie" | "nieznane";
export type Klasa = "premium" | "srednia" | "budzet";
export type Poziom = "A" | "B";
export type Licencja = "zielony" | "zolty" | "czerwony";

export interface Kategoria {
  slug: string;
  nazwa: string;
  grupa: string;
  ikona: string;
  poziom: Poziom;
  sprzedazBezMontazu: boolean;
  opisKrotki: string;
}

export interface DefinicjaAtrybutu {
  klucz: string;
  etykieta: string;
  jednostka?: string;
  kierunek?: "wiecej_lepiej" | "mniej_lepiej";
}

export interface WymogKominowy {
  klucz: string;
  etykieta: string;
  wartosc: string | null;
  poziom: "musi" | "powinno" | "nie_dotyczy" | "do_weryfikacji";
  zrodlo?: { url: string; strona: number; data: string };
}

export interface Produkt {
  slug: string;
  producent: string;
  model: string;
  kategoria: string;
  kategoriaDoWeryfikacji?: boolean;
  klasa: Klasa | null;
  mocKw: number | null;
  zakresMocy: [number, number] | null;
  cenaBrutto: number | null;
  zrodloCeny: string | null;
  gwarancjaLata: number | null;
  listaZum: TakNie;
  ekoprojekt: TakNie;
  wymaga3Faz: TakNie;
  atrybuty: Record<string, number | string | boolean | null>;
  wymogiKominowe: WymogKominowy[];
  dokumenty: { rodzaj: string; nazwa: string; url: string | null }[];
  opis: string | null;
  zalety: string[];
  wady: string[];
  ocena: number | null;
  licencjaZdjec: Licencja;
  /** Zdjęcie do publikacji – tylko grafika z licencją „zielony”; brak = placeholder. */
  zdjecie?: { url: string; wlasciciel: string | null } | null;
  status: "do_weryfikacji" | "zweryfikowane";
  demo: boolean;
}

export interface Osprzet {
  slug: string;
  nazwa: string;
  rodzaj: string;
  klasa: Klasa;
  cenaBrutto: number | null;
  jednostka: string;
  /** Pojemność [l] dla zasobników i buforów (z nazwy / karty produktu); brak = nieznana. */
  pojemnoscL?: number | null;
  demo: boolean;
}

export interface Instalator {
  id: string;
  nazwa: string;
  nip: string;
  miasto: string;
  wojewodztwa: string[];
  powiaty: string[];
  kategorie: string[];
  aktywny: boolean;
  wstrzymany: boolean;
  certyfikaty: { nazwa: string; wazneDo: string }[];
  odbior: "webhook" | "crm" | "email";
  sredniCzasReakcjiMin: number | null;
  demo: boolean;
}

export type StatusZapytania =
  | "nowe" | "do_recznego_przydzialu" | "przydzielone" | "przyjete" | "odrzucone"
  | "kontakt" | "ogledziny" | "oferta" | "montaz" | "wygrana" | "przegrana" | "wygasle";

export interface Zapytanie {
  id: string;
  numer: string;
  utworzono: string;
  status: StatusZapytania;
  klient: { imie: string; telefon: string; email: string | null };
  kodPocztowy: string;
  wojewodztwo: string;
  powiat: string;
  gmina: string;
  kategoria: string;
  produkt: string | null;
  wersja: Klasa | null;
  metraz: number;
  rokBudowy: string;
  zapotrzebowanieKw: number | null;
  wycenaBrutto: number | null;
  cennik: string;
  instalatorId: string | null;
  zrodlo: string;
  termin: string;
  zdjecia: number;
  dostarczenia: { kanal: string; status: "dostarczone" | "blad" | "ponawiane" | "w_kolejce" | "mail_awaryjny"; kiedy: string; ms: number | null; proba: number }[];
  /** Dane domu i wynik doboru zapisane z zapytaniem (jak kolumny Zapytanie.daneDomu / wynikDoboru); brak = nieznane. */
  daneDomu?: Record<string, unknown> | null;
  wynikDoboru?: Record<string, unknown> | null;
  demo: boolean;
}
