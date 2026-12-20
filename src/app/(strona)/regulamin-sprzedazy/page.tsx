import type { Metadata } from "next";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { bazaDostepna } from "@/lib/db";
import { data } from "@/lib/format";
import { regulaminAktualny } from "@/lib/sprzedaz/serwer";
import { regulaminDomyslny } from "@/lib/sprzedaz/ustawienia";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/regulamin-sprzedazy" }, title: "Regulamin sprzedaży", description: "Regulamin sprzedaży zestawów grzewczych w serwisie Piecomat.", robots: { index: false, follow: true } };

/** Regulamin sprzedaży – wersjonowany w panelu; do czasu wgrania treści przez prawnika pokazujemy szkic. */
export default async function RegulaminSprzedazy() {
  const r = bazaDostepna() ? await regulaminAktualny() : regulaminDomyslny;
  return (
    <>
      <NaglowekStrony nadtytul="Strona prawna" tytul="Regulamin sprzedaży" opis={`Wersja ${r.wersja}${r.utworzono ? ` z ${data(r.utworzono)}` : ""}`} />
      <Kontener className="max-w-3xl space-y-4 pb-10">
        {r.szkic && <Uwaga rodzaj="ostrzezenie">To szkic do uzupełnienia przez prawnika – nie jest jeszcze obowiązującym regulaminem.</Uwaga>}
        <div className="karta p-5 text-sm whitespace-pre-line md:p-6">{r.tresc}</div>
      </Kontener>
    </>
  );
}
