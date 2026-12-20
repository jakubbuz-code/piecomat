import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { JsonLd } from "@/components/JsonLd";
import { adresSerwisu, breadcrumbJsonLd, sciezkaRedakcji } from "@/lib/seo";
import { ZRODLA, dataPolska } from "@/lib/tresci/zrodla";
import { marka } from "@/config/marka";

/** Data ostatniej aktualizacji tej strony (opis redakcji i metodologii). */
const AKTUALIZACJA = "2026-12-20";

export const metadata: Metadata = {
  title: "Redakcja i metodologia",
  description: "Kto przygotowuje treści Piecomatu, jak liczymy zapotrzebowanie na moc i porównujemy modele, z jakich źródeł korzystamy (lista ZUM, EPREL, karty producentów).",
  alternates: { canonical: sciezkaRedakcji },
};

const ZRODLA_DANYCH = [
  { nazwa: ZRODLA.listaZum.nazwa, url: ZRODLA.listaZum.url, opis: "Czy urządzenie jest na liście wymaganej w programie Czyste Powietrze." },
  { nazwa: "EPREL – europejska baza etykiet energetycznych (Komisja Europejska)", url: "https://eprel.ec.europa.eu/", opis: "Klasa energetyczna, efektywność sezonowa i głośność z karty produktu." },
  { nazwa: "Karty katalogowe i instrukcje producentów", url: null, opis: "Moc, zakres modulacji, wymagania instalacyjne i kominowe – z numerem strony dokumentu, gdy go mamy." },
  { nazwa: ZRODLA.cpGlowna.nazwa, url: ZRODLA.cpGlowna.url, opis: "Zasady i progi dotacji – zawsze z datą sprawdzenia." },
];

export default function Redakcja() {
  return (
    <>
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "Redakcja" }])} />
      <JsonLd dane={{
        "@context": "https://schema.org",
        "@type": "AboutPage",
        name: "Redakcja i metodologia",
        url: `${adresSerwisu}${sciezkaRedakcji}`,
        dateModified: AKTUALIZACJA,
        publisher: { "@type": "Organization", name: marka.nazwa, url: adresSerwisu },
      }} />
      <NaglowekStrony nadtytul="Redakcja" tytul="Kto pisze i skąd bierzemy liczby" opis="Wszystko, co czytasz w Piecomacie – poradniki, dobór mocy i porównania – przygotowuje jeden zespół według tych samych zasad. Tu opisujemy, jak pracujemy." />
      <Kontener className="max-w-3xl space-y-10 pb-12">
        <section aria-labelledby="kto" className="karta p-6 md:p-8">
          <h2 id="kto" className="text-2xl">Kto przygotowuje treści</h2>
          <div className="mt-3 space-y-3 text-pomocniczy">
            <p><strong className="text-granat">Redakcja {marka.nazwa}</strong> – zespół, który pisze poradniki, uzupełnia katalog modeli i pilnuje źródeł. Poradniki podpisujemy jako Redakcja, bo każdy tekst przechodzi przez więcej niż jedną osobę.</p>
            <p><strong className="text-granat">Kuba</strong> – założyciel serwisu. Odpowiada za zasady redakcyjne i metodologię doboru. Pełne dane założyciela uzupełnimy wkrótce.</p>
          </div>
        </section>

        <section aria-labelledby="dobor" className="space-y-3">
          <h2 id="dobor" className="text-2xl">Jak liczymy zapotrzebowanie na moc</h2>
          <div className="space-y-3 text-pomocniczy">
            <p>Dobór zaczyna się od kilku pytań o dom: powierzchnię, rok budowy lub stan ocieplenia oraz ciepłą wodę. Na tej podstawie szacujemy moc grzewczą ze wskaźników zapisanych w naszej bazie i pokazujemy <strong className="text-granat">zakres</strong>, a nie jedną „dokładną” liczbę.</p>
            <p>Do zakresu doliczamy moc na ciepłą wodę użytkową, jeśli ją wybierzesz. Wynik zaokrąglamy na zewnątrz, żeby nie udawać precyzji, której szacunek nie ma. Wiążącą moc ustala instalator po oględzinach albo na podstawie audytu energetycznego.</p>
            <p>Zestaw dobieramy według schematu producenta. Jeśli w bazie nie ma pasującego modelu albo danych, nie dobieramy go „na oko” – zostawiamy to instalatorowi.</p>
          </div>
        </section>

        <section aria-labelledby="porownania" className="space-y-3">
          <h2 id="porownania" className="text-2xl">Jak porównujemy modele</h2>
          <div className="space-y-3 text-pomocniczy">
            <p>Porównujemy parametry z kart producentów i oficjalnych baz. Kolejność modeli wynika z dopasowania do Twojego domu i z parametrów, a nie z płatności – <Link href="/jak-zarabiamy" className="link">tak zarabiamy</Link>.</p>
            <p>Ceny w sklepach pokazujemy z datą i linkiem do sklepu. Nie oceniamy cen, których nie znamy.</p>
          </div>
        </section>

        <section aria-labelledby="zrodla" className="space-y-3">
          <h2 id="zrodla" className="text-2xl">Źródła</h2>
          <ul className="space-y-3">
            {ZRODLA_DANYCH.map((z) => (
              <li key={z.nazwa} className="karta p-4">
                <p className="font-semibold text-granat">{z.url ? <a href={z.url} className="link" rel="noopener" target="_blank">{z.nazwa}</a> : z.nazwa}</p>
                <p className="mt-1 text-sm text-pomocniczy">{z.opis}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="weryfikacja" className="space-y-3">
          <h2 id="weryfikacja" className="text-2xl">Zasada „do weryfikacji”</h2>
          <p className="text-pomocniczy">Nie wymyślamy parametrów, wymagań kominowych, cen ani kwot dotacji. Jeśli czegoś nie potwierdziliśmy w źródle, piszemy „do weryfikacji” zamiast liczby. Dane pokazowe oznaczamy etykietą „demo”.</p>
          <Uwaga>Widzisz błąd albo nieaktualną liczbę? Napisz do nas przez <Link href="/asystent" className="link">asystenta</Link> – poprawimy i zaktualizujemy datę.</Uwaga>
        </section>

        <p className="text-sm text-pomocniczy">Data aktualizacji: {dataPolska(AKTUALIZACJA)}</p>
      </Kontener>
    </>
  );
}
