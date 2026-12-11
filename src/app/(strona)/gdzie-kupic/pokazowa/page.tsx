import type { Metadata } from "next";
import Link from "next/link";
import { Kontener } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { param, type SP } from "@/components/porownaj/pomocnicze";

export const metadata: Metadata = { title: "Oferta pokazowa", robots: { index: false, follow: false } };

/** Cel przejścia dla ofert pokazowych (demo) – w wersji docelowej klient trafia tu prosto do sklepu partnera. */
export default async function OfertaPokazowa({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sklep = param(sp, "sklep").slice(0, 60);
  const produkt = param(sp, "produkt");
  const powrot = /^[a-z0-9-]{1,120}$/.test(produkt) ? `/produkty/${produkt}#gdzie-kupic` : "/porownaj";
  return (
    <Kontener className="py-12 md:py-20">
      <div className="karta mx-auto max-w-xl space-y-4 p-6 md:p-8">
        <Demo />
        <h1 className="text-2xl md:text-3xl">To jest oferta pokazowa</h1>
        <p>
          {sklep ? <>„{sklep}” to sklep fikcyjny. </> : null}
          W wersji docelowej przycisk „Przejdź do sklepu” prowadzi prosto do oferty w sklepie partnera, a Piecomat odnotowuje samo przejście (bez danych osobowych).
        </p>
        <p className="text-sm text-pomocniczy">Ceny w ofertach pokazowych są wyliczone z pokazowych cen urządzeń DemoTherm i nie są cenami żadnego sklepu.</p>
        <Link href={powrot} className="przycisk">Wróć do porównania ofert</Link>
      </div>
    </Kontener>
  );
}
