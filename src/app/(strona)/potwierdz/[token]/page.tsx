import type { Metadata } from "next";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { bazaDostepna } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { ODPOWIEDZI, RODZAJE_POTWIERDZENIA, stanPotwierdzenia, type RodzajPotwierdzenia } from "@/lib/centralka/potwierdzenie";
import { potwierdzeniePoTokenie } from "@/lib/centralka/potwierdzenieBaza";
import { FormularzPotwierdzenia } from "./Formularz";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Potwierdź kontakt z firmą", robots: { index: false, follow: false }, referrer: "no-referrer" };

async function dane(token: string) {
  const p = bazaDostepna() ? await potwierdzeniePoTokenie(token) : null;
  return p ? { p, stan: stanPotwierdzenia(p, new Date()) } : null;
}

/** Potwierdzenie przez klienta wyniku kontaktu oznaczonego przez instalatora (link jednorazowy z SMS i e-maila). */
export default async function Potwierdz({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await dane(token);
  const p = d?.p;
  const spotkanie = p?.rodzaj === "spotkanie";
  const firma = p?.wynikKontaktu.instalator.nazwa ?? "";
  const termin = p?.wynikKontaktu.terminSpotkania;
  return (
    <Kontener className="max-w-xl py-10">
      <NaglowekStrony tytul={spotkanie ? "Potwierdź termin oględzin" : "Czy firma kontaktowała się z Tobą?"} />
      {!d || !p || p.wynikKontaktu.zapytanie.zanonimizowano || !(RODZAJE_POTWIERDZENIA as readonly string[]).includes(p.rodzaj) ? (
        <p className="karta p-5">Link jest nieaktualny albo niepoprawny.</p>
      ) : d.stan === "odpowiedziano" ? (
        <p className="karta p-5">Odpowiedź została już zapisana. Dziękujemy!</p>
      ) : d.stan === "wygaslo" ? (
        <p className="karta p-5">Link wygasł. Jeśli coś się nie zgadza, napisz do nas.</p>
      ) : (
        <div className="karta space-y-4 p-5">
          {spotkanie
            ? <p>Firma <strong>{firma}</strong> zgłosiła, że umówiła z Tobą oględziny{termin ? <> na <strong>{dataGodzina(termin)}</strong></> : null} (zapytanie {p.wynikKontaktu.zapytanie.numer}). Czy to się zgadza?</p>
            : <p>Firma <strong>{firma}</strong> zgłosiła, że nie udało się umówić spotkania (zapytanie {p.wynikKontaktu.zapytanie.numer}). Czy firma kontaktowała się z Tobą?</p>}
          <p className="text-sm text-pomocniczy">Twoja odpowiedź pomaga nam sprawdzać wiarygodność firm. Nie przekazujemy jej nikomu poza firmą i nadzorem Piecomatu.</p>
          <FormularzPotwierdzenia token={token} odpowiedzi={Object.entries(ODPOWIEDZI[p.rodzaj as RodzajPotwierdzenia])} />
        </div>
      )}
    </Kontener>
  );
}
