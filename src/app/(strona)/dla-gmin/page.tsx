import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Ikona } from "@/components/ui/Ikona";
import { DoUzupelnienia } from "@/components/tresci/DoUzupelnienia";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";
import { marka } from "@/config/marka";

export const metadata: Metadata = {
  title: "Dla gmin i doradców energetycznych",
  description: "Bezpłatne narzędzia dla mieszkańców bez zbierania kontaktów: dobór mocy, porównanie źródeł ciepła, karta domu do wydruku i materiały o Czystym Powietrzu ze źródłami.",
  alternates: { canonical: "/dla-gmin" },
};

const NARZEDZIA = [
  { ikona: "dom", tytul: "Dobór mocy i technologii", tekst: "Mieszkaniec opisuje dom i widzi przedział mocy oraz to, co założyliśmy, gdy czegoś nie wiedział.", href: "/dobor" },
  { ikona: "porownaj", tytul: "Porównanie źródeł ciepła", tekst: "Pompa ciepła, pellet, drewno, gaz – koszty w latach na własnych cenach energii.", href: "/porownaj/zrodla-ciepla" },
  { ikona: "dotacja", tytul: "FAQ o Czystym Powietrzu", tekst: "Kwoty, progi i ścieżki wniosku z linkami do stron programu i datą sprawdzenia.", href: "/faq" },
  { ikona: "dokument", tytul: "Sprawdź ofertę instalatora", tekst: "Lista kontrolna i pytania do wykonawcy – zanim mieszkaniec podpisze umowę.", href: "/sprawdz-oferte" },
];

export default function DlaGmin() {
  return (
    <>
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "Dla gmin" }])} />
      <NaglowekStrony
        nadtytul="Dla gmin, operatorów programu i doradców energetycznych"
        tytul="Narzędzia dla mieszkańców – bez zbierania kontaktów"
        opis="Doradca nie może polecić firmy ani modelu, ale może dać mieszkańcowi rzetelne narzędzie. Wersja dla gmin nie ma żadnego formularza kontaktowego ani przekazywania danych instalatorom."
      />
      <Kontener className="space-y-10 pb-12">
        <section aria-labelledby="narzedzia">
          <h2 id="narzedzia" className="text-2xl md:text-3xl">Co mieszkaniec dostaje za darmo</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {NARZEDZIA.map((n) => (
              <Link key={n.href} href={n.href} className="karta flex gap-4 p-5 transition hover:border-plomien">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-biel text-zar"><Ikona nazwa={n.ikona} /></span>
                <span>
                  <span className="block font-semibold">{n.tytul}</span>
                  <span className="mt-1 block text-sm text-pomocniczy">{n.tekst}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="bez-leadow" className="grid gap-6 lg:grid-cols-2">
          <div className="karta p-6 md:p-8">
            <h2 id="bez-leadow" className="text-2xl">Wersja bez leadów – co to znaczy</h2>
            <ul className="mt-4 space-y-3 text-pomocniczy">
              {[
                "Brak formularzy zapytań o montaż i brak przekazywania danych firmom.",
                "Brak reklam i linków partnerskich w materiałach dla gminy.",
                "Karta domu (moc, wymagania, pytania do instalatora) do wydruku na dyżurze doradcy – w przygotowaniu.",
                "Każda liczba z linkiem do źródła i datą sprawdzenia; braki oznaczone „do weryfikacji”.",
              ].map((t) => <li key={t} className="flex gap-3"><Ikona nazwa="check" className="mt-0.5 h-5 w-5 shrink-0 text-dotacja" /><span>{t}</span></li>)}
            </ul>
            <p className="mt-4 text-sm text-pomocniczy">Link do wersji bez leadów dla gminy: <DoUzupelnienia>adres i sposób wyłączenia formularzy (np. parametr lub subdomena)</DoUzupelnienia></p>
          </div>
          <div className="karta p-6 md:p-8">
            <h2 className="text-2xl">Materiały dla mieszkańców</h2>
            <ul className="mt-4 space-y-2">
              <li><Link href="/poradniki/czyste-powietrze-2026-krok-po-kroku" className="link">Czyste Powietrze krok po kroku</Link></li>
              <li><Link href="/poradniki/lista-zum-jak-sprawdzic-urzadzenie" className="link">Lista ZUM – jak sprawdzić urządzenie</Link></li>
              <li><Link href="/poradniki/jak-czytac-oferte-instalatora" className="link">Jak czytać ofertę instalatora</Link></li>
              <li><Link href="/poradniki/ile-kosztuje-ogrzewanie-pompa-ciepla" className="link">Ile kosztuje ogrzewanie pompą ciepła – jak policzyć</Link></li>
              <li><Link href="/poradniki/komin-a-nowy-kociol" className="link">Komin a nowy kocioł</Link></li>
            </ul>
            <p className="mt-4 text-sm text-pomocniczy">Ulotka i plakat do punktu konsultacyjnego: <DoUzupelnienia>PDF do przygotowania</DoUzupelnienia></p>
          </div>
        </section>

        <section aria-labelledby="wspolpraca" className="karta bg-granat p-6 text-white md:p-8">
          <h2 id="wspolpraca" className="text-2xl text-white">Współpraca z gminą</h2>
          <div className="mt-3 grid gap-6 md:grid-cols-[1.4fr_1fr]">
            <div className="space-y-3 text-white/85">
              <p>Proponujemy pilotaż: gmina lub doradca energetyczny korzysta z narzędzi i materiałów w wersji bez zbierania kontaktów, a my zbieramy uwagi i poprawiamy dane.</p>
              <p>Warunki współpracy ustalamy indywidualnie. Nie podajemy tu cennika, bo go jeszcze nie ma – <span className="font-semibold text-white">nie zgadujemy</span>.</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-4 text-sm">
              <p className="font-semibold">Kontakt w sprawie współpracy</p>
              <p className="mt-2"><DoUzupelnienia>e-mail i telefon do Kuby</DoUzupelnienia></p>
            </div>
          </div>
        </section>

        <Uwaga>{marka.zastrzezenie} Narzędzia nie zastępują dokumentów programu ani decyzji funduszu.</Uwaga>
      </Kontener>
    </>
  );
}
