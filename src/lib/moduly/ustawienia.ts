import { z } from "zod";

/**
 * Ustawienia modułów fazy D (sekcja 15: każdy moduł ma przełącznik i parametry w panelu nadzoru).
 * Zapis w tabeli Konfiguracja. Zasada nadrzędna: żadnych wartości z pamięci – liczby puste (null) do uzupełnienia
 * przez nadzór; pusta wartość wyłącza zależną funkcję (np. brak interwału = brak przypomnień, brak RRSO = moduł ukryty).
 */

export const KLUCZE_MODULOW = {
  przeglady: "moduly.przeglady",
  wnioski: "moduly.wnioski",
  opinie: "moduly.opinie",
  finansowanie: "moduly.finansowanie",
} as const;
export type Modul = keyof typeof KLUCZE_MODULOW;

const calkowita = (min: number, max: number) => z.number().int().min(min).max(max).nullable();
const procent = z.number().min(0).max(1000).nullable();
const krotki = (max: number) => z.string().trim().max(max);

// ───────── 15c Przeglądy ─────────

export const schematPrzegladow = z.object({
  wlaczony: z.boolean(),
  /** Interwał, gdy producent nie podaje go w DTR / warunkach gwarancji. null = brak przypomnień dla takich urządzeń. */
  interwalDomyslnyMies: calkowita(1, 120),
  /** Ile dni przed terminem wysłać pierwsze przypomnienie. null = przypomnienia wyłączone. */
  dniPrzed: calkowita(0, 365),
  /** Co ile dni ponowić przypomnienie bez potwierdzenia. null = bez ponowień. */
  ponowienieDni: calkowita(1, 365),
  /** Ile przypomnień łącznie dla jednego terminu. null = jedno. */
  maksPrzypomnien: calkowita(1, 10),
});
export type UstawieniaPrzegladow = z.infer<typeof schematPrzegladow>;
export const domyslnePrzegladow: UstawieniaPrzegladow = { wlaczony: false, interwalDomyslnyMies: null, dniPrzed: null, ponowienieDni: null, maksPrzypomnien: null };

// ───────── 15d Wnioski o dotację ─────────

const klucz = z.string().trim().min(1).max(60).regex(/^[a-z0-9_-]+$/, "Klucz: małe litery, cyfry, „-” i „_”.");
export const schematDokumentu = z.object({
  klucz,
  nazwa: krotki(200).min(2, "Podaj nazwę dokumentu."),
  opis: krotki(500),
  /** Kto przygotowuje dokument – na tej podstawie checklisty klienta i instalatora. */
  dla: z.enum(["klient", "instalator", "oba"]),
  /** Skąd pozycja: dokument programu (nazwa, wersja, strona) – wymagane, żeby lista nie była wymyślona. */
  zrodlo: krotki(300).min(3, "Podaj źródło (dokument programu, wersja, strona)."),
});
export type DokumentWymagany = z.infer<typeof schematDokumentu>;
export const schematScenariusza = z.object({ klucz, nazwa: krotki(200).min(2, "Podaj nazwę scenariusza."), dokumenty: z.array(schematDokumentu).max(60) });
export type Scenariusz = z.infer<typeof schematScenariusza>;
export const schematEtapu = z.object({ klucz, nazwa: krotki(80).min(2) });

export const schematWnioskow = z.object({
  wlaczony: z.boolean(),
  /** Etapy statusu wniosku (konfigurowalne). */
  etapy: z.array(schematEtapu).min(1, "Podaj co najmniej jeden etap.").max(20),
  /** Scenariusze i listy dokumentów – PUSTE do uzupełnienia z dokumentów programu. */
  scenariusze: z.array(schematScenariusza).max(30),
  /** Ile dni przed terminem uzupełnienia przypomnieć o brakach. null = bez przypomnień. */
  dniPrzypomnienia: calkowita(0, 365),
});
export type UstawieniaWnioskow = z.infer<typeof schematWnioskow>;
/** Etapy z przykładu w specyfikacji (15d), do zmiany przez nadzór. Scenariusze i dokumenty puste. */
export const domyslneWnioskow: UstawieniaWnioskow = {
  wlaczony: false,
  etapy: [
    { klucz: "przygotowanie", nazwa: "Przygotowanie" },
    { klucz: "zlozony", nazwa: "Złożony" },
    { klucz: "uzupelnienie", nazwa: "Uzupełnienie" },
    { klucz: "umowa", nazwa: "Umowa" },
    { klucz: "rozliczenie", nazwa: "Rozliczenie" },
  ],
  scenariusze: [],
  dniPrzypomnienia: null,
};

// ───────── 15b Opinie ─────────

export const schematOpinii = z.object({
  /** Główny przełącznik modułu: publikacja zatwierdzonych opinii. Domyślnie wyłączony. */
  wlaczony: z.boolean(),
  /** Wpływ na rekomendacje instalatorów – działa tylko przy włączonym module. */
  wplywNaRanking: z.boolean(),
  /** Zbieranie opinii (prośba po „montaż zakończony”) – od startu (sekcja 20), niezależnie od publikacji. */
  zbieranie: z.boolean(),
  /** Zasady publikacji i informacja, jak weryfikujemy opinie – treść wgrywa admin. */
  zasady: krotki(5000),
});
export type UstawieniaOpinii = z.infer<typeof schematOpinii>;
export const domyslneOpinii: UstawieniaOpinii = { wlaczony: false, wplywNaRanking: false, zbieranie: true, zasady: "" };

// ───────── 15e Finansowanie ─────────

/** Przykład reprezentatywny – wszystkie wartości od partnera finansowego, nic nie jest liczone ani zakładane przez Piecomat. */
export const schematPrzykladu = z.object({
  kwotaKredytuGrosze: calkowita(1, 2_000_000_000),
  okresMies: calkowita(1, 240),
  liczbaRat: calkowita(1, 240),
  rataGrosze: calkowita(1, 2_000_000_000),
  oprocentowanieProc: procent,
  rrsoProc: procent,
  prowizjaGrosze: calkowita(0, 2_000_000_000),
  calkowityKosztGrosze: calkowita(0, 2_000_000_000),
  calkowitaKwotaDoZaplatyGrosze: calkowita(1, 2_000_000_000),
  dataWyliczenia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});
export type PrzykladReprezentatywny = z.infer<typeof schematPrzykladu>;

export const schematFinansowania = z.object({
  wlaczony: z.boolean(),
  partner: krotki(120),
  /** Parametry od partnera. Którykolwiek pusty = kalkulator i moduł ukryte. */
  rrsoProc: procent,
  oprocentowanieProc: procent,
  prowizjaProc: procent,
  okresyMies: z.array(z.number().int().min(1).max(240)).max(24),
  kwotaMinGrosze: calkowita(1, 2_000_000_000),
  kwotaMaxGrosze: calkowita(1, 2_000_000_000),
  przyklad: schematPrzykladu,
});
export type UstawieniaFinansowania = z.infer<typeof schematFinansowania>;
export const pustyPrzyklad: PrzykladReprezentatywny = {
  kwotaKredytuGrosze: null, okresMies: null, liczbaRat: null, rataGrosze: null, oprocentowanieProc: null, rrsoProc: null,
  prowizjaGrosze: null, calkowityKosztGrosze: null, calkowitaKwotaDoZaplatyGrosze: null, dataWyliczenia: null,
};
export const domyslneFinansowania: UstawieniaFinansowania = {
  wlaczony: false, partner: "", rrsoProc: null, oprocentowanieProc: null, prowizjaProc: null, okresyMies: [], kwotaMinGrosze: null, kwotaMaxGrosze: null, przyklad: pustyPrzyklad,
};

// ───────── Odczyt z bazy: uszkodzony lub częściowy zapis nie może włączyć modułu ani wstawić liczby ─────────

const SCHEMATY = { przeglady: schematPrzegladow, wnioski: schematWnioskow, opinie: schematOpinii, finansowanie: schematFinansowania } as const;
const DOMYSLNE = { przeglady: domyslnePrzegladow, wnioski: domyslneWnioskow, opinie: domyslneOpinii, finansowanie: domyslneFinansowania } as const;
export type Ustawienia = { przeglady: UstawieniaPrzegladow; wnioski: UstawieniaWnioskow; opinie: UstawieniaOpinii; finansowanie: UstawieniaFinansowania };

/** Scala zapis z bazy z wartościami domyślnymi; zapis niezgodny ze schematem = wartości domyślne (moduł wyłączony). */
export function scalUstawienia<M extends Modul>(modul: M, zapis: unknown): Ustawienia[M] {
  const d = DOMYSLNE[modul];
  const o = zapis && typeof zapis === "object" && !Array.isArray(zapis) ? zapis : {};
  const w = SCHEMATY[modul].safeParse({ ...d, ...o });
  return (w.success ? w.data : d) as Ustawienia[M];
}

export function sprawdzUstawienia<M extends Modul>(modul: M, wartosc: unknown): { ok: true; wartosc: Ustawienia[M] } | { ok: false; blad: string } {
  const w = SCHEMATY[modul].safeParse(wartosc);
  if (!w.success) {
    const i = w.error.issues[0];
    return { ok: false, blad: `${i.path.join(".") || "ustawienia"}: ${i.message}` };
  }
  return { ok: true, wartosc: w.data as Ustawienia[M] };
}

export const NAZWY_MODULOW: Record<Modul, string> = {
  przeglady: "15c Przeglądy i serwis",
  wnioski: "15d Pomoc we wniosku o dotację",
  opinie: "15b Opinie (publikacja)",
  finansowanie: "15e Finansowanie",
};
