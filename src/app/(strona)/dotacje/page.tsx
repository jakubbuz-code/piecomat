import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { marka } from "@/config/marka";
import { KalkulatorDotacji } from "./KalkulatorDotacji";
import { trybDemo } from "@/lib/demo/tryb";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";

export const metadata: Metadata = {
  alternates: { canonical: "/dotacje" },
  title: "Kalkulator dotacji Czyste Powietrze",
  description: "Kalkulator dotacji z programu Czyste Powietrze. Kwotę pokażemy po uzupełnieniu reguł z dokumentów NFOŚiGW. Piecomat nie jest związany z programem.",
};

export const dynamic = "force-dynamic";

export default async function Dotacje() {
  const r = await regulaDotacjiNaDzien();
  const regula = r ? { wersja: r.wersja, dane: r.dane, demo: r.demo ?? false, obowiazujeOd: null, obowiazujeDo: null } : null;
  return (
    <>
      <NaglowekStrony nadtytul="Dotacje" tytul="Sprawdź, ile dotacji możesz dostać" opis="Kalkulator programu Czyste Powietrze. Kwotę pokażemy dopiero po uzupełnieniu reguł z dokumentów NFOŚiGW." />
      <Kontener className="grid gap-6 pb-10 lg:grid-cols-[1.2fr_1fr]">
        <KalkulatorDotacji regula={regula} />
        <div className="space-y-4">
          <section className="karta p-5">
            <h2 className="text-lg text-dotacja">Co już wiemy</h2>
            <ul className="mt-3 space-y-3 text-sm">
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />Od 1.01.2027 program nie wspiera ogrzewania elektrycznego innego niż pompy ciepła.</li>
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />Kotły gazowe nie są wspierane.</li>
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />Zestaw bez montażu domyślnie traktujemy jako niekwalifikowalny do dotacji.</li>
            </ul>
            <p className="mt-3 text-xs text-pomocniczy">Pozostałe warunki (progi dochodowe, poziomy, kwoty maksymalne, wymagania typu lista ZUM) uzupełnimy z dokumentów programu.</p>
          </section>
          <section className="karta p-5">
            <div className="flex items-center gap-2"><h2 className="text-lg">Pomoc we wniosku</h2><Odznaka rodzaj="dotacja">wkrótce</Odznaka></div>
            <p className="mt-2 text-sm text-pomocniczy">Planujemy listę wymaganych dokumentów dopasowaną do Twojego scenariusza, przesyłanie plików, status wniosku (przygotowanie, złożony, uzupełnienie, umowa, rozliczenie) i przypomnienia o terminach. Porządkujemy i pomagamy, ale nie składamy wniosku za Ciebie.</p>
            {trybDemo() && <p className="mt-3 text-sm">Zobacz, jak to będzie wyglądać w <Link href="/strefa-klienta/demo" className="link">strefie klienta</Link>.</p>}
          </section>
        </div>
      </Kontener>
      <Kontener className="pb-6">
        <Uwaga rodzaj="dotacja">Decyzję o dofinansowaniu podejmuje fundusz, a wynik kalkulatora zawsze jest szacunkiem. {marka.zastrzezenie}</Uwaga>
      </Kontener>
    </>
  );
}
