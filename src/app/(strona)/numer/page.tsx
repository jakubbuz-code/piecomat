import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { DoWeryfikacji } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { formatNumeru, numerPiecomatu } from "@/lib/centralka/operator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Numer Piecomatu – dzwonimy z tego numeru",
  description: "Jeśli dzwoni do Ciebie numer Piecomatu, to my: łączymy Cię z jednym instalatorem z Twojej okolicy w sprawie zapytania o ogrzewanie. Zapisz numer w kontaktach.",
};

/**
 * Numer Piecomatu jako marka: połączenia z instalatorem idą przez naszą centralę,
 * więc klient widzi jeden, stały numer – ta strona wyjaśnia, kto dzwoni i dlaczego.
 */
export default function NumerPiecomatu() {
  const numer = numerPiecomatu();
  return (
    <>
      <NaglowekStrony
        nadtytul="Kto dzwoni?"
        tytul="Dzwonimy z numeru Piecomatu – to my"
        opis="Po wysłaniu zapytania o montaż albo oględziny zadzwoni do Ciebie instalator – ale z naszego numeru. Dzięki temu wiesz, że to rozmowa w sprawie Twojego zgłoszenia, a nie przypadkowa oferta."
      />
      <Kontener className="space-y-8 pb-16">
        <section aria-labelledby="h-numer" className="karta flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div>
            <h2 id="h-numer" className="text-sm font-semibold tracking-wide text-pomocniczy uppercase">Numer Piecomatu</h2>
            {numer ? (
              <p className="mt-2 text-3xl font-bold tracking-tight text-granat md:text-4xl"><a href={`tel:${numer}`} className="hover:underline">{formatNumeru(numer)}</a></p>
            ) : (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-bold text-granat">Numer w przygotowaniu <DoWeryfikacji /></p>
            )}
          </div>
          {numer ? (
            <a href="/api/numer/vcard" download="piecomat.vcf" className="przycisk min-h-12 px-6"><Ikona nazwa="telefon" /> Zapisz numer w kontaktach</a>
          ) : (
            <p className="max-w-sm text-sm text-pomocniczy">Gdy numer będzie aktywny, pokażemy go tutaj razem z przyciskiem „Zapisz numer w kontaktach”.</p>
          )}
        </section>

        <section aria-labelledby="h-jak" className="grid gap-4 md:grid-cols-3">
          <h2 id="h-jak" className="sr-only">Jak to działa</h2>
          <div className="karta space-y-2 p-6">
            <h3 className="text-lg">Jeden instalator, nie dziesięciu</h3>
            <p className="text-sm">Twoje zapytanie dostaje jedna firma z Twojej okolicy. Łączymy Was przez naszą centralę – nie rozsyłamy Twojego numeru do wielu wykonawców.</p>
          </div>
          <div className="karta space-y-2 p-6">
            <h3 className="text-lg">Zawsze ten sam numer</h3>
            <p className="text-sm">Instalator dzwoni do Ciebie z numeru Piecomatu. Możesz też oddzwonić na ten numer – połączymy Cię z firmą, która prowadzi Twoje zapytanie.</p>
          </div>
          <div className="karta space-y-2 p-6">
            <h3 className="text-lg">Rozmowy są nagrywane</h3>
            <p className="text-sm">Na początku rozmowy usłyszysz komunikat o nagrywaniu. Nagrania służą do rozstrzygania reklamacji i sprawdzania jakości obsługi.</p>
            <p className="text-sm"><DoWeryfikacji /> <span className="text-pomocniczy">treść komunikatu o nagrywaniu i zasady przechowywania nagrań – do weryfikacji przez prawnika.</span></p>
          </div>
        </section>

        <section className="space-y-2 text-sm text-pomocniczy">
          <p>Ktoś dzwoni z innego numeru i podaje się za Piecomat? Nie podawaj danych i napisz do nas – szczegóły w <Link className="link" href="/polityka-prywatnosci">polityce prywatności</Link>.</p>
          <p>Nie wysyłałeś zapytania? Sprawdź <Link className="link" href="/jak-zarabiamy">jak działamy</Link> albo <Link className="link" href="/dobor">dobierz ogrzewanie</Link>.</p>
        </section>
      </Kontener>
    </>
  );
}
