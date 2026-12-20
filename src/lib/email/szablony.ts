import { marka } from "@/config/marka";
import { etykietaKategorii } from "@/lib/etykiety";

/**
 * Szablony e-maili (tekst, bez HTML – nic do wstrzyknięcia). Dane osobowe minimalnie:
 * e-mail do instalatora o nowym zapytaniu nie zawiera telefonu ani e-maila klienta (widoczne w panelu po przyjęciu).
 */
export interface TrescEmaila { szablon: string; temat: string; tekst: string }

const stopka = `\n\n--\n${marka.nazwa} (${marka.domena})\n${marka.zastrzezenie}`;
/** Bez znaków nowej linii w temacie (wstrzyknięcie nagłówków) i bez znaków sterujących w danych. */
export const bezpiecznyTemat = (t: string) => t.replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200);
const linia = (v: string | null | undefined) => (v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").slice(0, 500);

export function potwierdzenieZapytania(d: { numer: string; imie: string; linkZdjec: string | null; linkStrefy?: string | null; godziny: { od: string; do: string; dni: string } }): TrescEmaila {
  return {
    szablon: "potwierdzenie_zapytania",
    temat: bezpiecznyTemat(`Mamy Twoje zapytanie ${d.numer}`),
    tekst: `Dzień dobry ${linia(d.imie)},

dziękujemy za zapytanie w serwisie ${marka.nazwa}. Numer zapytania: ${d.numer}.

Co dalej:
- Zadzwoni do Ciebie instalator z Twojego powiatu albo nasz konsultant (godziny pracy: ${d.godziny.od}–${d.godziny.do}, ${d.godziny.dni}), żeby umówić bezpłatne oględziny. Twoje dane dostaje tylko jeden instalator.
- Na oględzinach instalator sprawdzi konfigurację i przygotuje wiążącą ofertę. Pokazane kwoty są szacunkiem – wiążąca cena jest po weryfikacji instalatora.
${d.linkStrefy ? `- Status zapytania, dokumenty i dalsze kroki sprawdzisz w strefie klienta (bez hasła; link ważny 90 dni, nie przekazuj go innym):\n  ${d.linkStrefy}\n` : ""}${d.linkZdjec ? `- Zdjęcia kotłowni, komina i tabliczki starego kotła przyspieszą weryfikację. Możesz je dosłać tutaj (link ważny 30 dni, nie przekazuj go innym):\n  ${d.linkZdjec}\n` : ""}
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
Kategoria: ${linia(d.kategoria ? etykietaKategorii(d.kategoria) : null) || "brak danych"}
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
    .replace(/(\/zdjecia\?(?:[^\s]*&)?t=)[A-Za-z0-9_.-]+/g, `$1${ZAMASKOWANY_TOKEN}`)
    .replace(/(\/strefa-klienta\/)[A-Za-z0-9_.-]+/g, `$1${ZAMASKOWANY_TOKEN}`)
    .replace(/(\/wizyta\/)[A-Za-z0-9_.-]+/g, `$1${ZAMASKOWANY_TOKEN}`);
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

// ───────── Faza D: strefa klienta, przeglądy, opinie, wnioski ─────────

const linkStrefyTekst = (link: string) => `${link}\n(link do strefy klienta – działa bez hasła, nie przekazuj go innym)`;

export function nowyLinkStrefy(d: { numer: string; link: string; waznyDni: number }): TrescEmaila {
  return {
    szablon: "link_strefy",
    temat: bezpiecznyTemat(`Link do strefy klienta – zapytanie ${d.numer}`),
    tekst: `Dzień dobry,\n\nna prośbę wysłaną ze strony przesyłamy nowy link do strefy klienta dla zapytania ${d.numer} (ważny ${d.waznyDni} dni):\n${linkStrefyTekst(d.link)}\n\nJeśli to nie Ty prosiłeś o link, zignoruj tę wiadomość.${stopka}`,
  };
}

export function montazZakonczony(d: { numer: string; imie: string; urzadzenie: string; link: string; prosbaOOpinie: boolean }): TrescEmaila {
  return {
    szablon: "montaz_zakonczony",
    temat: bezpiecznyTemat(`Montaż zakończony – zapytanie ${d.numer}`),
    tekst: `Dzień dobry ${linia(d.imie)},\n\ninstalator oznaczył montaż urządzenia (${linia(d.urzadzenie)}) jako zakończony.
W strefie klienta znajdziesz dane urządzenia, termin przeglądu (jeśli producent go określa) i ustawienia przypomnień.
${d.prosbaOOpinie ? "Będzie nam miło, jeśli ocenisz pracę instalatora (gwiazdki i krótki komentarz) – zajmie to minutę.\n" : ""}
${linkStrefyTekst(d.link)}${stopka}`,
  };
}

export function przypomnieniePrzegladu(d: { imie: string; urzadzenie: string; termin: string; link: string; numer: number }): TrescEmaila {
  return {
    szablon: "przypomnienie_przegladu",
    temat: bezpiecznyTemat(`${d.numer > 1 ? "Ponowne przypomnienie" : "Przypomnienie"}: przegląd urządzenia do ${d.termin}`),
    tekst: `Dzień dobry ${linia(d.imie)},\n\nzbliża się termin przeglądu urządzenia ${linia(d.urzadzenie)}: ${d.termin}.
Regularny przegląd jest zwykle warunkiem gwarancji producenta.

Jeśli chcesz umówić przegląd, kliknij „Potwierdzam, chcę umówić przegląd” w strefie klienta – dopiero wtedy przekażemy prośbę instalatorowi.
Bez potwierdzenia nie dzwonimy. W tym samym miejscu wyłączysz przypomnienia jednym kliknięciem.
${linkStrefyTekst(d.link)}${stopka}`,
  };
}

export function przypomnienieWniosku(d: { numerZapytania: string; termin: string; braki: string[]; link: string }): TrescEmaila {
  return {
    szablon: "przypomnienie_wniosku",
    temat: bezpiecznyTemat(`Wniosek o dotację: brakujące dokumenty (termin ${d.termin})`),
    tekst: `Dzień dobry,\n\nwe wniosku o dotację (zapytanie ${d.numerZapytania}) brakuje jeszcze dokumentów przed terminem ${d.termin}:
${d.braki.map((b) => `- ${linia(b)}`).join("\n")}

Dokumenty dodasz w strefie klienta. Pomagamy uporządkować wniosek, ale nie składamy go za Ciebie – decyzję podejmuje fundusz.
${linkStrefyTekst(d.link)}${stopka}`,
  };
}

export function noweZapytanieSerwisowe(d: { urzadzenie: string; termin: string; linkPanelu: string }): TrescEmaila {
  return {
    szablon: "zapytanie_serwisowe",
    temat: bezpiecznyTemat("Klient potwierdził przegląd – umów termin"),
    tekst: `Dzień dobry,\n\nklient potwierdził chęć umówienia przeglądu urządzenia ${linia(d.urzadzenie)} (termin wg interwału: ${d.termin}).
Szczegóły i dane kontaktowe w panelu instalatora:\n${d.linkPanelu}${stopka}`,
  };
}

// ───────── Etap 15: sprzedaż zestawów ─────────

export function platnoscPrzyjeta(d: { numer: string; kwota: string; status: string; link: string; testowa: boolean }): TrescEmaila {
  return {
    szablon: "sprzedaz_platnosc",
    temat: bezpiecznyTemat(`Przyjęliśmy płatność – zamówienie ${d.numer}`),
    tekst: `Dzień dobry,

przyjęliśmy płatność ${d.kwota} za zamówienie ${d.numer}.${d.testowa ? " (TRYB TESTOWY – atrapa operatora, żadne pieniądze nie zostały pobrane.)" : ""}
Status zamówienia: ${linia(d.status)}.

Status, dostawę i prawo odstąpienia od umowy sprawdzisz w strefie klienta (nie przekazuj linku innym):
${d.link}${stopka}`,
  };
}

export function zmianaStatusuZamowienia(d: { numer: string; status: string; link: string }): TrescEmaila {
  return {
    szablon: "sprzedaz_status",
    temat: bezpiecznyTemat(`Zamówienie ${d.numer}: ${d.status}`),
    tekst: `Dzień dobry,

status Twojego zamówienia ${d.numer}: ${linia(d.status)}.

Szczegóły w strefie klienta:
${d.link}${stopka}`,
  };
}

export function potwierdzenieOdstapienia(d: { numer: string; kiedy: string; link: string }): TrescEmaila {
  return {
    szablon: "sprzedaz_odstapienie",
    temat: bezpiecznyTemat(`Potwierdzenie otrzymania oświadczenia o odstąpieniu – ${d.numer}`),
    tekst: `Dzień dobry,

potwierdzamy otrzymanie oświadczenia o odstąpieniu od umowy dla zamówienia ${d.numer} (złożone ${linia(d.kiedy)}).
O sposobie odesłania towaru i zwrocie płatności poinformujemy osobno.

Strefa klienta:
${d.link}${stopka}`,
  };
}

// ───────── Połączenia pomostowe (spotkanie umówione, pytanie o wizytę, sprzeczności) ─────────

/** Adres instalacji z zapytania: formularz nie zbiera ulicy – kod pocztowy, gmina, powiat (ulica do uzgodnienia w rozmowie). */
const adresInstalacji = (d: { kodPocztowy: string; gmina: string | null; powiat: string | null; wojewodztwo: string | null }) =>
  [linia(d.kodPocztowy), d.gmina ? `gm. ${linia(d.gmina)}` : null, d.powiat ? `pow. ${linia(d.powiat)}` : null, d.wojewodztwo ? `woj. ${linia(d.wojewodztwo)}` : null].filter(Boolean).join(", ");

export interface DaneSpotkania {
  numer: string; termin: string; imie: string; telefon: string; email: string | null;
  kodPocztowy: string; gmina: string | null; powiat: string | null; wojewodztwo: string | null;
  firma: string; telefonFirmy: string | null; emailFirmy: string | null;
}

export function spotkanieKlienta(d: DaneSpotkania): TrescEmaila {
  return {
    szablon: "spotkanie_klienta",
    temat: bezpiecznyTemat(`Umówione oględziny – zapytanie ${d.numer}`),
    tekst: `Dzień dobry ${linia(d.imie)},

potwierdzamy umówione spotkanie (bezpłatne oględziny) w sprawie zapytania ${d.numer}.

Termin: ${linia(d.termin)}
Adres instalacji: ${adresInstalacji(d)} (dokładny adres ustalony w rozmowie)
Firma: ${linia(d.firma)}
${d.telefonFirmy ? `Telefon firmy: ${linia(d.telefonFirmy)}\n` : ""}${d.emailFirmy ? `E-mail firmy: ${linia(d.emailFirmy)}\n` : ""}
Przekazaliśmy firmie Twoje imię, numer telefonu${d.email ? ", adres e-mail" : ""} i adres instalacji, żeby mogła potwierdzić wizytę.
Po terminie zapytamy Cię krótko, czy instalator był – to pomaga nam dbać o jakość firm.

Jeśli termin Ci nie pasuje, skontaktuj się bezpośrednio z firmą albo odpisz na tę wiadomość.${stopka}`,
  };
}

export function spotkanieInstalatora(d: DaneSpotkania): TrescEmaila {
  return {
    szablon: "spotkanie_instalatora",
    temat: bezpiecznyTemat(`Spotkanie umówione – zapytanie ${d.numer}`),
    tekst: `Dzień dobry,

oznaczyliście spotkanie umówione w sprawie zapytania ${d.numer}.

Termin: ${linia(d.termin)}
Klient: ${linia(d.imie)}
Telefon klienta: ${linia(d.telefon)}
${d.email ? `E-mail klienta: ${linia(d.email)}\n` : ""}Adres instalacji: ${adresInstalacji(d)} (ulica i numer – według ustaleń z rozmowy)

Dane klienta są też w panelu instalatora. Po terminie zapytamy klienta, czy wizyta się odbyła.${stopka}`,
  };
}

export function pytanieOWizyte(d: { numer: string; imie: string; firma: string; termin: string; link: string }): TrescEmaila {
  return {
    szablon: "pytanie_o_wizyte",
    temat: bezpiecznyTemat(`Czy instalator był? – zapytanie ${d.numer}`),
    tekst: `Dzień dobry ${linia(d.imie)},

${linia(d.termin)} miało się odbyć spotkanie z firmą ${linia(d.firma)} (zapytanie ${d.numer}).
Czy instalator był u Ciebie? Odpowiedz jednym kliknięciem (link jednorazowy, nie przekazuj go innym):
${d.link}

Dziękujemy – Twoja odpowiedź pomaga nam sprawdzać wiarygodność firm.${stopka}`,
  };
}

export function sprzecznoscInstalatora(d: { numer: string; liczba: number; blokada: boolean; linkPanelu: string }): TrescEmaila {
  return {
    szablon: d.blokada ? "blokada_przydzialow" : "ostrzezenie_sprzecznosc",
    temat: bezpiecznyTemat(d.blokada ? "Przydziały zapytań wstrzymane – Piecomat" : `Ostrzeżenie: sprzeczność przy zapytaniu ${d.numer}`),
    tekst: `Dzień dobry,

po odsłuchu rozmowy przy zapytaniu ${d.numer} nadzór Piecomatu stwierdził sprzeczność: kontakt oznaczono jako stracony, a rozmowa wskazuje umówienie spotkania.
Liczba stwierdzonych sprzeczności: ${d.liczba}.
${d.blokada ? "Zgodnie z zasadami współpracy nowe przydziały zapytań dla Waszej firmy zostały wstrzymane do wyjaśnienia. Skontaktujcie się z nami." : "Kolejna sprzeczność może spowodować wstrzymanie przydziałów zapytań."}

Szczegóły w panelu: ${d.linkPanelu}${stopka}`,
  };
}
