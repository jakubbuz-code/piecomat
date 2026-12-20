import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Ikona } from "@/components/ui/Ikona";
import { Odznaka } from "@/components/ui/Odznaka";

export const metadata: Metadata = {
  alternates: { canonical: "/dla-instalatorow" },
  title: "Dla instalatorów",
  description: "Dostawaj zapytania od domów z pełną konfiguracją: dane domu, wynik doboru i zestaw według schematu producenta. Ty ustalasz obszar i kategorie urządzeń.",
};

const korzysci = [
  { ikona: "dokument", t: "Zapytania z pełną konfiguracją", o: "Dane domu, wynik doboru, zestaw według schematu producenta, lista materiałów i wycena z użytym cennikiem." },
  { ikona: "dom", t: "Ty ustalasz obszar i kategorie", o: "Województwa, powiaty i rodzaje urządzeń, które obsługujesz. Możesz też czasowo wstrzymać przyjmowanie zapytań." },
  { ikona: "kalkulator", t: "Własny cennik prac", o: "Klient widzi cenę montażu według Twojego cennika, gdy jesteś rekomendowanym instalatorem dla jego powiatu." },
  { ikona: "check", t: "Weryfikacja konfiguracji", o: "Zatwierdzasz, poprawiasz zestaw albo zlecasz oględziny. Dopiero zatwierdzona konfiguracja może zostać opłacona." },
];

const odbior = [
  { t: "Webhook", o: "Podpisane żądania do Twojej strony lub systemu, z ponawianiem i logiem dostarczenia." },
  { t: "CRM", o: "Integracja z CRM-em. Statusy mogą wracać do nas przez API." },
  { t: "E-mail", o: "Najprostsza opcja: zapytanie w wiadomości, bez integracji." },
];

export default function DlaInstalatorow() {
  return (
    <>
      <NaglowekStrony
        nadtytul="Dla instalatorów"
        tytul="Zapytania od klientów, którzy wiedzą, czego chcą"
        opis="Klient dobiera zestaw, poznaje szacunkowy koszt z montażem i zostawia kontakt. Ty dostajesz kompletną konfigurację do sprawdzenia."
      >
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href="/dla-instalatorow/rejestracja" className="przycisk">Zarejestruj firmę</Link>
          <Link href="/logowanie" className="przycisk-drugi">Zaloguj się do panelu</Link>
        </div>
      </NaglowekStrony>

      <Kontener className="py-8">
        <h2 className="text-2xl md:text-3xl">Co zyskujesz</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {korzysci.map((k) => (
            <div key={k.t} className="karta p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-biel text-granat"><Ikona nazwa={k.ikona} className="h-6 w-6" /></span>
              <p className="mt-3 font-naglowek text-lg font-bold">{k.t}</p>
              <p className="mt-1 text-pomocniczy">{k.o}</p>
            </div>
          ))}
        </div>
      </Kontener>

      <Kontener className="py-8">
        <h2 className="text-2xl md:text-3xl">Jak trafiają do Ciebie zapytania</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {odbior.map((o) => (
            <div key={o.t} className="karta p-5"><p className="font-naglowek text-lg font-bold">{o.t}</p><p className="mt-1 text-sm text-pomocniczy">{o.o}</p></div>
          ))}
        </div>
        <p className="mt-4 text-sm text-pomocniczy">Zapytania są deduplikowane po numerze telefonu, a przy błędzie dostarczenia wysyłamy e-mail awaryjny. Nadzór przypisuje rekomendowanego instalatora do województwa i powiatu, przy czym powiat ma pierwszeństwo przed województwem.</p>
      </Kontener>

      <Kontener className="py-8">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="karta p-5"><p className="font-naglowek text-lg font-bold">Czas reakcji</p><p className="mt-1 text-sm text-pomocniczy">Nadzór ustawia limit czasu na przyjęcie zapytania. Po jego przekroczeniu zapytanie trafia do kolejnego instalatora z regionu. Klient tego nie widzi, a Ty widzisz, że zapytanie wygasło.</p></div>
          <div className="karta p-5"><p className="font-naglowek text-lg font-bold">Centralka Piecomatu</p><p className="mt-1 text-sm text-pomocniczy">Kontakt z klientem przez numer centralki, z zapisem połączeń przy zapytaniu. Nagrywanie tylko jako opcja, z komunikatem dla rozmówców.</p></div>
          <div className="karta p-5"><div className="flex items-center gap-2"><p className="font-naglowek text-lg font-bold">Portfel</p><Odznaka rodzaj="neutralna">wkrótce</Odznaka></div><p className="mt-1 text-sm text-pomocniczy">Przedpłata i automatyczna opłata za umówione spotkanie (potwierdzone przez klienta) – przyjęcie zapytania jest bezpłatne. Gdy klient zaprzeczy spotkaniu albo zapytanie okaże się niepoprawne, opłata nie jest naliczana albo wraca do portfela. Faktury przez KSeF. Cena za spotkanie ustalana w umowie.</p></div>
        </div>
      </Kontener>

      <Kontener className="py-8">
        <div className="karta flex flex-col items-start justify-between gap-5 p-7 md:flex-row md:items-center">
          <div><h2 className="text-2xl">Dołącz do instalatorów Piecomatu</h2><p className="mt-2 max-w-xl text-pomocniczy">Rejestracja obejmuje weryfikację firmy, uprawnień i ubezpieczenia. Konto aktywuje nadzór po sprawdzeniu danych.</p></div>
          <div className="flex flex-col gap-3 sm:flex-row"><Link href="/dla-instalatorow/rejestracja" className="przycisk">Zarejestruj firmę</Link><Link href="/logowanie" className="przycisk-drugi">Logowanie</Link></div>
        </div>
      </Kontener>
    </>
  );
}
