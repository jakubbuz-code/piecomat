/**
 * Ustawienia sprzedaży z panelu (Konfiguracja „sprzedaz.ustawienia”) i szkic regulaminu sprzedaży.
 * Bez wartości domyślnych: brak kwoty zaliczki = zaliczka niedostępna.
 */
export const KLUCZ_SPRZEDAZY = "sprzedaz.ustawienia";

export interface UstawieniaSprzedazy {
  /** Kwota zaliczki brutto w groszach; null = zaliczka niedostępna (tylko płatność całości). */
  zaliczkaGrosze: number | null;
}

export const domyslneSprzedazy: UstawieniaSprzedazy = { zaliczkaGrosze: null };

export function scalSprzedaz(w: unknown): UstawieniaSprzedazy {
  const v = (w as { zaliczkaGrosze?: unknown } | null | undefined)?.zaliczkaGrosze;
  return { zaliczkaGrosze: typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null };
}

/**
 * Szkic regulaminu sprzedaży (wersja 0, gdy w bazie nie ma żadnej wersji). Zawiera wyłącznie punkty wymagane
 * ustawą o prawach konsumenta jako nagłówki do uzupełnienia – bez wymyślonych klauzul. Treść docelowa: prawnik.
 */
export const SZKIC_REGULAMINU = `SZKIC – DO UZUPEŁNIENIA PRZEZ PRAWNIKA. Dokument nie jest jeszcze obowiązującym regulaminem.

1. Sprzedawca
[do uzupełnienia: pełna nazwa, adres, NIP, REGON/KRS, adres e-mail i telefon kontaktowy]

2. Przedmiot sprzedaży
Zestawy urządzeń grzewczych i osprzętu zatwierdzone przez instalatora po weryfikacji konfiguracji. Montaż nie jest przedmiotem sprzedaży – rozlicza go instalator.
[do uzupełnienia: główne cechy świadczenia, sposób zawarcia umowy]

3. Cena i płatność
Cena brutto zestawu jest podawana przed złożeniem zamówienia. [do uzupełnienia: sposoby płatności, zaliczka, koszty dostawy]

4. Dostawa
Towar jest wysyłany z hurtowni na adres podany przez klienta. [do uzupełnienia: termin i sposób dostawy, koszty]

5. Prawo odstąpienia od umowy
Konsument może odstąpić od umowy zawartej na odległość w terminie 14 dni bez podawania przyczyny. Termin biegnie od objęcia towaru w posiadanie.
Oświadczenie można złożyć w strefie klienta albo [do uzupełnienia: inne sposoby, adres, wzór formularza odstąpienia].
Zwrot płatności następuje niezwłocznie, nie później niż w terminie 14 dni od otrzymania oświadczenia.
[do uzupełnienia: koszty odesłania towaru, wyjątki od prawa odstąpienia, przedsiębiorcy na prawach konsumenta]

6. Reklamacje
[do uzupełnienia: odpowiedzialność za zgodność towaru z umową, sposób i termin rozpatrzenia reklamacji, gwarancja producenta]

7. Dane osobowe
Zasady przetwarzania danych opisuje polityka prywatności.

8. Postanowienia końcowe
[do uzupełnienia]`;

export interface WersjaRegulaminu { wersja: number; tresc: string; szkic: boolean; utworzono: Date | null }
export const regulaminDomyslny: WersjaRegulaminu = { wersja: 0, tresc: SZKIC_REGULAMINU, szkic: true, utworzono: null };
