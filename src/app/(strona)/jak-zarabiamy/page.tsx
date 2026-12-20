import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { SORTOWANIA, KRYTERIA_RANKINGU } from "@/lib/porownanie/modele";
import { DOMYSLNA_WAZNOSC_GODZIN } from "@/lib/gdzieKupic/oferty";

export const metadata: Metadata = {
  alternates: { canonical: "/jak-zarabiamy" },
  title: "Jak zarabiamy i jak ustalamy kolejność",
  description: "Piecomat ma dwa źródła przychodu: linki partnerskie do sklepów i zapytania o montaż przekazywane instalatorom. Ranking i dobór od nich nie zależą – tu wyjaśniamy, jak powstaje kolejność.",
};

/**
 * Przejrzystość (dyrektywa Omnibus – główne parametry rankingu; oznaczanie treści płatnych).
 * Bez kwot i stawek: nie podajemy liczb, których nie mamy potwierdzonych umową.
 */
export default function JakZarabiamy() {
  return (
    <>
      <NaglowekStrony
        nadtytul="Przejrzystość"
        tytul="Jak zarabiamy"
        opis="Piecomat jest bezpłatny dla właścicieli domów. Zarabiamy na dwa sposoby – i oba trzymamy osobno, żeby żaden z nich nie wpływał na to, co Ci polecamy."
      />
      <Kontener className="space-y-10 pb-16">
        <section aria-labelledby="h-zrodla" className="grid gap-4 md:grid-cols-2">
          <h2 id="h-zrodla" className="sr-only">Dwa źródła przychodu</h2>
          <div className="karta space-y-3 p-6">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Źródło 1</p>
            <h3 className="text-xl">Linki partnerskie do sklepów</h3>
            <p className="text-sm">W sekcji „Gdzie kupić” pokazujemy oferty sklepów. Gdy przejdziesz do sklepu przez taki link, sklep lub sieć partnerska może zapłacić nam za przejście albo prowizję od zakupu.</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Taki link zawsze ma oznaczenie <Odznaka>link partnerski</Odznaka> i otwiera się w nowej karcie.</li>
              <li>Cena w sklepie jest dla Ciebie taka sama jak bez naszego linku.</li>
              <li>Oferty sortujemy <strong>wyłącznie po cenie</strong> (przy równej cenie: niższa znana dostawa, potem nazwa sklepu) – nigdy po wysokości prowizji.</li>
              <li>Ukrywamy oferty niedostępne i takie, których sklep nie potwierdził w ostatnim czasie (domyślnie {DOMYSLNA_WAZNOSC_GODZIN} godziny od aktualizacji).</li>
              <li>Przejście zapisujemy bez danych osobowych: bez adresu IP i bez ciasteczek – tylko ofertę, miejsce na stronie i cenę w chwili kliknięcia. Identyfikator tego zapisu może trafić do sklepu lub sieci, żeby rozliczyć prowizję.</li>
            </ul>
          </div>
          <div className="space-y-3 rounded-karta border-2 border-plomien/40 bg-plomien/5 p-6">
            <p className="text-xs font-semibold tracking-wide text-zar uppercase">Źródło 2</p>
            <h3 className="text-xl">Zapytania o montaż dla instalatorów</h3>
            <p className="text-sm">Gdy wyślesz zapytanie o montaż, przekazujemy je <strong>jednemu</strong> instalatorowi współpracującemu z nami w Twoim powiecie. Instalator płaci nam za przekazane zapytanie.</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Twoje zapytanie nie jest sprzedawane kilku firmom – kontaktuje się jedna.</li>
              <li>Dane przekazujemy tylko za Twoją zgodą, wyrażoną w formularzu.</li>
              <li>To, że instalator nam płaci, nie wpływa na dobór urządzenia, wycenę orientacyjną ani kolejność modeli.</li>
            </ul>
            <Link href="/zapytanie" className="przycisk">Zapytaj o montaż</Link>
          </div>
        </section>

        <section id="kolejnosc" aria-labelledby="h-kolejnosc" className="scroll-mt-24 space-y-4">
          <h2 id="h-kolejnosc" className="text-2xl">Jak powstaje kolejność</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="karta p-5">
              <h3 className="text-lg">Porównywarka modeli</h3>
              <p className="mt-1 text-sm text-pomocniczy">Kolejność wybierasz sam. Każde sortowanie ma jedno jawne kryterium; remisy rozstrzyga nazwa modelu.</p>
              <ul className="mt-3 space-y-1 text-sm">
                {SORTOWANIA.map((s) => <li key={s.klucz}>• {s.etykieta}</li>)}
              </ul>
              <p className="mt-3 text-sm">Domyślnie: <strong>dopasowanie do mocy domu</strong> – najpierw najbliższa moc nie mniejsza niż zapotrzebowanie, potem mniejsze moce. Modele bez danej wartości („do weryfikacji”) są na końcu. W regionie z uchwałą antysmogową urządzenia niedozwolone trafiają na koniec z ostrzeżeniem.</p>
            </div>
            <div className="karta p-5">
              <h3 className="text-lg">Propozycje w doborze</h3>
              <p className="mt-1 text-sm">Propozycje w wyniku doboru wynikają wyłącznie z danych Twojego domu (metraż, rok budowy, ocieplenie, sposób ogrzewania, zużycie paliwa) i policzonego z nich zapotrzebowania na moc, przepisów obowiązujących w Twoim regionie oraz parametrów urządzeń z dokumentów producentów. Moduł doboru nie zna stawek sklepów ani tego, który instalator nam płaci.</p>
              <h3 className="mt-4 text-lg">Rankingi</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {KRYTERIA_RANKINGU.map((k) => <li key={k.klucz}><strong>{k.tytul}:</strong> {k.opis}</li>)}
              </ul>
              <p className="mt-2 text-sm">Nie publikujemy własnych „ocen” w gwiazdkach – dopóki kryteria oceny nie są zatwierdzone i oparte na danych, pokazujemy tylko parametry z dokumentów producenta.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="h-oznaczenia" className="space-y-3">
          <h2 id="h-oznaczenia" className="text-2xl">Płatna widoczność i oznaczenia</h2>
          <p className="max-w-3xl text-sm">Producent lub dystrybutor może wykupić <strong>reklamę</strong> – zawsze w osobnym miejscu, poza listą modeli, rankingiem i propozycjami doboru, z wyraźnym oznaczeniem. Płatna widoczność nie zmienia doboru ani kolejności.</p>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="karta p-4"><dt><Odznaka>link partnerski</Odznaka></dt><dd className="mt-2 text-sm text-pomocniczy">Przejście do sklepu, za które możemy dostać wynagrodzenie.</dd></div>
            <div className="karta p-4"><dt><Odznaka rodzaj="partner">Reklama</Odznaka></dt><dd className="mt-2 text-sm text-pomocniczy">Płatna treść reklamodawcy, poza rankingiem i doborem.</dd></div>
            <div className="karta p-4"><dt><Odznaka rodzaj="demo">demo</Odznaka></dt><dd className="mt-2 text-sm text-pomocniczy">Dane pokazowe, fikcyjne – służą tylko do oceny wyglądu strony.</dd></div>
          </dl>
        </section>

        <p className="text-sm text-pomocniczy">Masz pytania o współpracę lub zauważyłeś coś, co budzi wątpliwości? Napisz do nas – dane kontaktowe znajdziesz w <Link href="/regulamin" className="link">regulaminie</Link>.</p>
      </Kontener>
    </>
  );
}
