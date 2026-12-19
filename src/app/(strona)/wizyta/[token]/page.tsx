import type { Metadata } from "next";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { bazaDostepna } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { pytanieOWizytePoTokenie } from "@/lib/centralka/pomostoweBaza";
import { FormularzWizyty } from "./Formularz";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Czy instalator był?", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Pytanie do klienta kilka dni po umówionym spotkaniu (link jednorazowy z e-maila). */
export default async function Wizyta({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const w = bazaDostepna() ? await pytanieOWizytePoTokenie(token) : null;
  return (
    <Kontener className="max-w-xl py-10">
      <NaglowekStrony tytul="Czy instalator był?" />
      {!w || w.zapytanie.zanonimizowano ? (
        <p className="karta p-5">Link jest nieaktualny albo niepoprawny.</p>
      ) : w.ankietaOdpowiedziano ? (
        <p className="karta p-5">Odpowiedź została już zapisana. Dziękujemy!</p>
      ) : (
        <div className="karta space-y-4 p-5">
          <p>Spotkanie z firmą <strong>{w.instalator.nazwa}</strong> {w.terminSpotkania ? <>zaplanowane na <strong>{dataGodzina(w.terminSpotkania)}</strong></> : null} (zapytanie {w.zapytanie.numer}).</p>
          <p className="text-sm text-pomocniczy">Twoja odpowiedź pomaga nam sprawdzać wiarygodność firm. Nie przekazujemy jej nikomu poza firmą i nadzorem Piecomatu.</p>
          <FormularzWizyty token={token} />
        </div>
      )}
    </Kontener>
  );
}
