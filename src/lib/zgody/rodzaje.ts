/**
 * Rodzaje zgód i umowy (sekcja 17). Treść wersji 1 = tekst, który formularze pokazywały od startu (log zgód ma wersję 1).
 * To SZKICE do weryfikacji prawnej – nowe wersje publikuje admin w panelu (/panel/tresci-prawne).
 */
export interface RodzajTresci { rodzaj: string; tytul: string; /** Treść wersji 1 (z kodu); null = brak – do wgrania przez admina. */ domyslna: string | null; gdzie: string }

export const UMOWA_INSTALATORA = "umowa_instalatora";

export const RODZAJE_TRESCI: RodzajTresci[] = [
  { rodzaj: "kontakt_telefoniczny", tytul: "Zgoda na kontakt telefoniczny", domyslna: "Zgadzam się na kontakt telefoniczny w sprawie mojego zapytania.", gdzie: "formularz zapytania (wymagana)" },
  { rodzaj: "przekazanie_instalatorom", tytul: "Zgoda na przekazanie zapytania instalatorom", domyslna: "Zgadzam się na przekazanie mojego zapytania instalatorom zarejestrowanym na platformie z mojego regionu.", gdzie: "formularz zapytania (wymagana)" },
  { rodzaj: "marketing_email", tytul: "Zgoda na marketing e-mail", domyslna: "Chcę otrzymywać informacje handlowe e-mailem.", gdzie: "formularz zapytania i formularz poradnika (opcjonalna)" },
  { rodzaj: "przypomnienia_przeglady", tytul: "Zgoda na przypomnienia o przeglądach", domyslna: "Chcę dostawać przypomnienia o przeglądach urządzenia.", gdzie: "formularz zapytania, strefa klienta (opcjonalna)" },
  { rodzaj: "przekazanie_partnerowi_finansowemu", tytul: "Zgoda na przekazanie danych partnerowi finansowemu", domyslna: "Zgadzam się na przekazanie moich danych (imię, telefon, e-mail, numer zapytania, kwota i okres) partnerowi finansowemu {partner} w celu przygotowania oferty finansowania.", gdzie: "strefa klienta – finansowanie (osobna, tylko gdy klient korzysta); {partner} = nazwa partnera" },
  { rodzaj: UMOWA_INSTALATORA, tytul: "Umowa instalatora z Piecomatem", domyslna: null, gdzie: "panel instalatora – akceptacja wymagana od każdej firmy" },
];

export const rodzajTresci = (rodzaj: string) => RODZAJE_TRESCI.find((r) => r.rodzaj === rodzaj);

export interface TrescAktualna { rodzaj: string; wersja: number; tytul: string; tresc: string | null; zKodu: boolean }

/** Wybór obowiązującej wersji: najwyższa z obowiazujeOd ≤ teraz; brak w bazie = wersja 1 z kodu (albo brak treści). */
export function wybierzAktualna(rodzaj: string, wersje: { wersja: number; tytul: string; tresc: string; obowiazujeOd: Date }[], teraz = new Date()): TrescAktualna | null {
  const def = rodzajTresci(rodzaj);
  const obow = wersje.filter((w) => w.obowiazujeOd <= teraz).sort((a, b) => b.wersja - a.wersja)[0];
  if (obow) return { rodzaj, wersja: obow.wersja, tytul: obow.tytul, tresc: obow.tresc, zKodu: false };
  if (!def) return null;
  return { rodzaj, wersja: 1, tytul: def.tytul, tresc: def.domyslna, zKodu: true };
}

/**
 * Wersja do zapisu w logu zgód: ta, którą klient widział (pole ukryte formularza), jeśli istnieje i już obowiązuje;
 * inaczej aktualna. Chroni przed zapisem nieistniejącej wersji podanej przez klienta.
 */
export function wersjaDoLogu(zFormularza: unknown, dozwolone: number[], aktualna: number): number {
  const n = typeof zFormularza === "string" ? Number(zFormularza) : NaN;
  return Number.isInteger(n) && dozwolone.includes(n) ? n : aktualna;
}
