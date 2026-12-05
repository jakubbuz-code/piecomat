import { marka } from "@/config/marka";

/**
 * Szablony e-maili (tekst, bez HTML – nic do wstrzyknięcia). Dane osobowe minimalnie:
 * e-mail do instalatora o nowym zapytaniu nie zawiera telefonu ani e-maila klienta (widoczne w panelu po przyjęciu).
 */
export interface TrescEmaila { szablon: string; temat: string; tekst: string }

const stopka = `\n\n--\n${marka.nazwa} (${marka.domena})\n${marka.zastrzezenie}`;
/** Bez znaków nowej linii w temacie (wstrzyknięcie nagłówków) i bez znaków sterujących w danych. */
export const bezpiecznyTemat = (t: string) => t.replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200);
const linia = (v: string | null | undefined) => (v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").slice(0, 500);

export function potwierdzenieZapytania(d: { numer: string; imie: string; linkZdjec: string | null; godziny: { od: string; do: string; dni: string } }): TrescEmaila {
  return {
    szablon: "potwierdzenie_zapytania",
    temat: bezpiecznyTemat(`Mamy Twoje zapytanie ${d.numer}`),
    tekst: `Dzień dobry ${linia(d.imie)},

dziękujemy za zapytanie w serwisie ${marka.nazwa}. Numer zapytania: ${d.numer}.

Co dalej:
- W godzinach pracy call center (${d.godziny.od}–${d.godziny.do}, ${d.godziny.dni}) zadzwonimy możliwie od razu. Poza godzinami oddzwonimy w najbliższym dniu roboczym.
- Instalator z Twojego regionu sprawdzi konfigurację i przygotuje wiążącą ofertę. Pokazane kwoty są szacunkiem – wiążąca cena jest po weryfikacji instalatora.
${d.linkZdjec ? `- Zdjęcia kotłowni, komina i tabliczki starego kotła przyspieszą weryfikację. Możesz je dosłać tutaj (link ważny 30 dni, nie przekazuj go innym):\n  ${d.linkZdjec}\n` : ""}
Jeśli to nie Ty wysłałeś zapytanie, zignoruj tę wiadomość albo odpisz – usuniemy dane.${stopka}`,
  };
}

export function noweZapytanieInstalatora(d: { numer: string; kategoria: string | null; wojewodztwo: string | null; powiat: string | null; terminPrzyjecia: string | null; linkPanelu: string }): TrescEmaila {
  const miejsce = [d.powiat ? `pow. ${linia(d.powiat)}` : null, d.wojewodztwo ? `woj. ${linia(d.wojewodztwo)}` : null].filter(Boolean).join(", ") || "brak danych";
  return {
    szablon: "nowe_zapytanie_instalatora",
    temat: bezpiecznyTemat(`Nowe zapytanie ${d.numer}`),
    tekst: `Dzień dobry,

w panelu instalatora czeka nowe zapytanie ${d.numer}.
Lokalizacja: ${miejsce}
Kategoria: ${linia(d.kategoria) || "brak danych"}
${d.terminPrzyjecia ? `Przyjmij do: ${d.terminPrzyjecia}. Potem zapytanie przejdzie do kolejnej firmy.\n` : ""}
Dane kontaktowe klienta zobaczysz w panelu po przyjęciu zapytania:
${d.linkPanelu}${stopka}`,
  };
}

export function awariaDostarczenia(d: { numer: string; cel: string | null; linkPanelu: string }): TrescEmaila {
  return {
    szablon: "awaria_dostarczenia",
    temat: bezpiecznyTemat(`AWARIA dostarczenia zapytania ${d.numer}`),
    tekst: `Nie udało się dostarczyć zapytania ${d.numer} (odbiorca: ${linia(d.cel) || "brak"}) mimo ponowień.\nSprawdź log dostarczeń: ${d.linkPanelu}${stopka}`,
  };
}

export function linkAktywacyjny(d: { firma: string; link: string; waznyGodz: number }): TrescEmaila {
  return {
    szablon: "link_aktywacyjny",
    temat: bezpiecznyTemat(`Aktywacja konta instalatora w serwisie ${marka.nazwa}`),
    tekst: `Dzień dobry,

konto firmy ${linia(d.firma)} w panelu instalatora ${marka.nazwa} zostało zweryfikowane.
Ustaw hasło pod adresem (link jednorazowy, ważny ${d.waznyGodz} godzin):
${d.link}

Jeśli link wygaśnie, napisz do nas – wyślemy nowy. Nie przekazuj tego linku innym osobom.${stopka}`,
  };
}

export function linkZmianyHasla(d: { firma: string; link: string; waznyGodz: number }): TrescEmaila {
  return {
    szablon: "link_zmiany_hasla",
    temat: bezpiecznyTemat(`Zmiana hasła do panelu instalatora ${marka.nazwa}`),
    tekst: `Dzień dobry,

na prośbę firmy ${linia(d.firma)} wysyłamy link do ustawienia nowego hasła w panelu instalatora ${marka.nazwa}
(link jednorazowy, ważny ${d.waznyGodz} godzin):
${d.link}

Dotychczasowe hasło działa do chwili ustawienia nowego. Jeśli nie prosiłeś o zmianę hasła, odpisz na tę wiadomość.
Nie przekazuj tego linku innym osobom.${stopka}`,
  };
}

/**
 * Maskowanie jednorazowych tokenów w linkach (aktywacja konta, zmiana hasła, dosyłanie zdjęć).
 * Prawdziwy link dostaje tylko dostawca wysyłki; w skrzynce nadawczej (baza, podgląd nadzoru) zostaje wersja zamaskowana.
 */
export const ZAMASKOWANY_TOKEN = "[ukryto]";
export function maskujTokeny(tekst: string): string {
  return tekst
    .replace(/(\/konto\/aktywuj\/)[A-Za-z0-9_-]+/g, `$1${ZAMASKOWANY_TOKEN}`)
    .replace(/(\/zdjecia\?(?:[^\s]*&)?t=)[A-Za-z0-9_.-]+/g, `$1${ZAMASKOWANY_TOKEN}`);
}

export function zgloszenieInstalatoraPrzyjete(d: { firma: string }): TrescEmaila {
  return {
    szablon: "zgloszenie_instalatora",
    temat: bezpiecznyTemat(`Otrzymaliśmy zgłoszenie firmy ${d.firma}`),
    tekst: `Dzień dobry,

dziękujemy za zgłoszenie firmy ${linia(d.firma)}. Nadzór sprawdzi dane firmy, uprawnienia i polisę OC.
Po weryfikacji wyślemy link do ustawienia hasła w panelu instalatora.${stopka}`,
  };
}

export function zgloszenieInstalatoraOdrzucone(d: { firma: string; powod: string }): TrescEmaila {
  return {
    szablon: "zgloszenie_instalatora_odrzucone",
    temat: bezpiecznyTemat(`Zgłoszenie firmy ${d.firma} – decyzja`),
    tekst: `Dzień dobry,

po weryfikacji nie możemy teraz aktywować konta firmy ${linia(d.firma)}.
Powód: ${linia(d.powod)}

Możesz odpisać na tę wiadomość z uzupełnionymi dokumentami.${stopka}`,
  };
}

export function poradnik(d: { maPlik: boolean; dataAktualizacji: string | null }): TrescEmaila {
  return {
    szablon: "poradnik",
    temat: bezpiecznyTemat("Poradnik: Czyste Powietrze krok po kroku"),
    tekst: `Dzień dobry,

${d.maPlik ? "w załączniku przesyłamy poradnik PDF o programie Czyste Powietrze." : "poradnik PDF o programie Czyste Powietrze jest w przygotowaniu – wyślemy go na ten adres, gdy będzie gotowy."}
${d.dataAktualizacji ? `Data aktualizacji poradnika: ${d.dataAktualizacji}.` : ""}
Poradnik ma charakter informacyjny. Decyzję o dofinansowaniu podejmuje fundusz.

Adres e-mail wykorzystaliśmy tylko do wysłania poradnika. Jeśli wyraziłeś zgodę na wiadomości marketingowe, możesz ją w każdej chwili wycofać, odpisując na tę wiadomość.${stopka}`,
  };
}
