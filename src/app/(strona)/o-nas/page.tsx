import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Ikona } from "@/components/ui/Ikona";
import { DoUzupelnienia } from "@/components/tresci/DoUzupelnienia";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";
import { ZRODLA, SPRAWDZONO_CP, dataPolska } from "@/lib/tresci/zrodla";
import { marka } from "@/config/marka";

export const metadata: Metadata = {
  title: "O nas – Nie zgadujemy",
  description: "Piecomat stoi po stronie właściciela domu: każda liczba ze źródłem, brak danych oznaczony „do weryfikacji”, ranking niezależny od pieniędzy. Kto stoi za serwisem i jak sprawdzamy dane.",
  alternates: { canonical: "/o-nas" },
};

const ZASADY = [
  { ikona: "dokument", tytul: "Każda liczba ma źródło", tekst: "Parametry urządzeń bierzemy z dokumentacji producenta (z numerem strony), zasady dotacji – ze stron programu, z datą sprawdzenia." },
  { ikona: "pytanie", tytul: "Brak danych = „do weryfikacji”", tekst: "Czego nie wiemy, nie zgadujemy. Puste pole jest uczciwsze niż liczba „z pamięci”." },
  { ikona: "tarcza", tytul: "Ranking nie jest na sprzedaż", tekst: "Płatna widoczność nie wpływa na dobór ani kolejność modeli. W kodzie serwisu jest automatyczny test, który nie pozwala reklamie zmienić rankingu." },
  { ikona: "uzytkownik", tytul: "Twój numer dostaje jedna firma", tekst: "Zapytanie o montaż trafia do jednego instalatora z Twojego powiatu, a nie do pięciu naraz." },
];

const CZEGO_NIE_ROBIMY = [
  "Nie składamy wniosków o dotację za klientów i nie bierzemy pełnomocnictw.",
  "Nie bierzemy zaliczek i nie obiecujemy dotacji – decyzję podejmuje fundusz.",
  "Nie sprzedajemy Twojego numeru kilku firmom.",
  "Nie oceniamy cen, których nie znamy.",
];

export default function ONas() {
  return (
    <>
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "O nas" }])} />
      <NaglowekStrony nadtytul="O nas" tytul="Nie zgadujemy." opis="Piecomat jest po Twojej stronie stołu. Zanim podpiszesz umowę na nowe ogrzewanie, wiesz, co powinno być w zestawie, skąd się biorą liczby i czego jeszcze nie wiadomo." />
      <Kontener className="space-y-10 pb-12">
        <section aria-labelledby="misja" className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="karta p-6 md:p-8">
            <h2 id="misja" className="text-2xl">Po co jest Piecomat</h2>
            <div className="mt-3 space-y-3 text-pomocniczy">
              <p>Wymiana ogrzewania to jedna z największych decyzji w domu. Właściciel dostaje zwykle kilka telefonów, kilka ofert o różnym zakresie i obietnice dotacji, których nikt nie może zagwarantować.</p>
              <p>Piecomat pomaga dobrać moc i technologię do konkretnego domu, porównać koszty w latach, sprawdzić dotację i <Link href="/sprawdz-oferte" className="link">sprawdzić ofertę instalatora</Link> – zanim cokolwiek podpiszesz.</p>
              <p>Hasło produktu: <strong className="text-granat">{marka.haslo}</strong> Zasada marki: <strong className="text-granat">nie zgadujemy</strong>.</p>
            </div>
          </div>
          <div className="karta bg-granat p-6 text-white md:p-8">
            <h2 className="text-2xl text-white">Czego nie robimy</h2>
            <ul className="mt-4 space-y-3">
              {CZEGO_NIE_ROBIMY.map((t) => <li key={t} className="flex gap-3"><Ikona nazwa="check" className="mt-0.5 h-5 w-5 shrink-0 text-plomien" /><span>{t}</span></li>)}
            </ul>
          </div>
        </section>

        <section aria-labelledby="zasady">
          <h2 id="zasady" className="text-2xl md:text-3xl">Nasze zasady</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ZASADY.map((z) => (
              <div key={z.tytul} className="karta p-5">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-biel text-zar"><Ikona nazwa={z.ikona} /></span>
                <h3 className="mt-3 text-lg">{z.tytul}</h3>
                <p className="mt-1 text-sm text-pomocniczy">{z.tekst}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="jak-sprawdzamy" className="karta p-6 md:p-8">
          <h2 id="jak-sprawdzamy" className="text-2xl">Jak sprawdzamy dane</h2>
          <ol className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              ["Urządzenia", "Moc, wymagania kominowe, osprzęt ze schematu i interwały przeglądów bierzemy z dokumentacji technicznej producenta. Przy wartości zapisujemy źródło i datę weryfikacji; status listy ZUM – z datą sprawdzenia."],
              ["Dotacje", `Kwoty, progi i zasady programu Czyste Powietrze cytujemy ze stron programu i NFOŚiGW, z linkiem. Ostatni przegląd źródeł: ${dataPolska(SPRAWDZONO_CP)}.`],
              ["Ceny", "Cenę pokazujemy tylko wtedy, gdy mamy cennik (np. hurtowni) – inaczej „wycena po kontakcie”. Dane pokazowe zawsze mają etykietę „demo”."],
            ].map(([t, o], i) => (
              <li key={t} className="rounded-2xl bg-biel p-4">
                <p className="text-sm font-semibold text-zar">Krok {i + 1}</p>
                <p className="mt-1 font-semibold">{t}</p>
                <p className="mt-1 text-sm text-pomocniczy">{o}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-pomocniczy">
            Przykład: kwoty dotacji na pompy ciepła w <Link href="/faq#ile-dotacji-pompa-ciepla" className="link">FAQ</Link> mają link do strony <a href={ZRODLA.cpNaCoIIle.url} className="link" target="_blank" rel="noopener noreferrer">Na co i ile?</a> programu. Znalazłeś błąd? <DoUzupelnienia>adres do zgłaszania błędów w danych</DoUzupelnienia>
          </p>
          <p className="mt-2 text-sm text-pomocniczy">Planujemy publiczny rejestr zmian w danych (co zmieniliśmy, na jakiej podstawie i kiedy).</p>
        </section>

        <section aria-labelledby="kto" className="grid gap-6 lg:grid-cols-2">
          <div className="karta p-6 md:p-8">
            <h2 id="kto" className="text-2xl">Kto stoi za serwisem</h2>
            <p className="mt-3 text-pomocniczy">Piecomat to serwis prywatnej firmy. Nie udajemy korporacji – za danymi stoi konkretna osoba, która odpowiada za ich jakość.</p>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="font-semibold">Właściciel i redakcja</dt><dd className="mt-1">Kuba – założyciel Piecomatu, odpowiada za dane i treści serwisu. <DoUzupelnienia>nazwisko i zdjęcie</DoUzupelnienia></dd></div>
              <div><dt className="font-semibold">Firma</dt><dd className="mt-1"><DoUzupelnienia>nazwa firmy, adres, NIP</DoUzupelnienia></dd></div>
              <div><dt className="font-semibold">Kontakt</dt><dd className="mt-1"><a href="mailto:kontakt@piecomat.pl" className="link">kontakt@piecomat.pl</a> <DoUzupelnienia>telefon</DoUzupelnienia></dd></div>
            </dl>
          </div>
          <div className="karta p-6 md:p-8">
            <h2 className="text-2xl">Na czym zarabiamy</h2>
            <p className="mt-3 text-pomocniczy">Dwa osobne źródła, których nie mieszamy:</p>
            <ul className="mt-3 space-y-2 text-sm text-pomocniczy">
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" /><span><strong className="text-granat">Linki partnerskie</strong> do sklepów – zawsze oznaczone „link partnerski”.</span></li>
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" /><span><strong className="text-granat">Opłata od instalatora</strong> za umówione spotkanie z klientem – jedno zapytanie, jedna firma; gdy klient zaprzeczy spotkaniu, opłata nie jest naliczana.</span></li>
            </ul>
            <p className="mt-3 text-sm text-pomocniczy">Żadne z nich nie zmienia doboru ani rankingu.</p>
          </div>
        </section>

        <Uwaga>{marka.zastrzezenie}</Uwaga>
      </Kontener>
    </>
  );
}
