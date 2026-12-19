import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { JsonLd } from "@/components/JsonLd";
import { ListaFaq } from "@/components/tresci/ListaFaq";
import { FAQ, faqJsonLd } from "@/lib/tresci/faq";
import { SPRAWDZONO_CP, dataPolska } from "@/lib/tresci/zrodla";
import { breadcrumbJsonLd } from "@/lib/seo";
import { marka } from "@/config/marka";

export const metadata: Metadata = {
  title: "Najczęstsze pytania (FAQ) – ogrzewanie i Czyste Powietrze",
  description: "Odpowiedzi o doborze mocy, pompach ciepła, kotłach, kosztach, dotacji Czyste Powietrze i montażu. Każda kwota z linkiem do oficjalnego źródła i datą sprawdzenia.",
  alternates: { canonical: "/faq" },
};

export default function StronaFaq() {
  return (
    <>
      <JsonLd dane={faqJsonLd()} />
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "Najczęstsze pytania" }])} />
      <NaglowekStrony
        nadtytul="Najczęstsze pytania"
        tytul="Pytania o ogrzewanie i dotacje"
        opis={<>{FAQ.length} odpowiedzi bez zgadywania. Każda kwota i zasada programu ma link do oficjalnej strony i datę sprawdzenia. Czego nie potwierdziliśmy – oznaczamy „do weryfikacji”.</>}
      />
      <Kontener className="max-w-3xl pb-12">
        <ListaFaq />
        <div className="mt-10 grid gap-3 sm:grid-cols-2">
          <Link href="/asystent" className="karta block p-5 transition hover:border-plomien">
            <p className="font-semibold">Nie ma Twojego pytania?</p>
            <p className="mt-1 text-sm text-pomocniczy">Zapytaj asystenta – odpowiada tylko z naszej zweryfikowanej bazy, ze źródłem.</p>
          </Link>
          <Link href="/sprawdz-oferte" className="karta block p-5 transition hover:border-plomien">
            <p className="font-semibold">Masz już ofertę instalatora?</p>
            <p className="mt-1 text-sm text-pomocniczy">Sprawdź, czego w niej brakuje, zanim podpiszesz umowę.</p>
          </Link>
        </div>
        <div className="mt-6"><Uwaga>Źródła programu Czyste Powietrze sprawdziliśmy {dataPolska(SPRAWDZONO_CP)}. Zasady programu się zmieniają – wiążące są dokumenty na stronie programu. {marka.zastrzezenie}</Uwaga></div>
      </Kontener>
    </>
  );
}
