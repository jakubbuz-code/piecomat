import Link from "next/link";
import { notFound } from "next/navigation";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaInstalatora, PrzyciskDemo, dniDo } from "@/components/panel/nadzor/Wspolne";
import { instalator, zapytania } from "@/lib/demo/operacje";
import { kategoria } from "@/lib/demo/katalog";
import { data } from "@/lib/format";
import { bazaDostepna } from "@/lib/db";
import { InstalatorZBazy } from "@/components/panel/nadzor/InstalatorzyZBazy";

export default async function SzczegolyInstalatora({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (bazaDostepna()) {
    const widok = await InstalatorZBazy({ id });
    if (!widok) notFound();
    return widok;
  }
  const i = instalator(id);
  if (!i) notFound();
  const jegoZapytania = zapytania.filter((z) => z.instalatorId === i.id);
  return (
    <>
      <Link href="/panel/instalatorzy" className="link text-sm">← Instalatorzy</Link>
      <div className="mt-3"><TytulPanelu tytul={i.nazwa} opis={`${i.miasto}, NIP ${i.nip}`} akcje={<div className="flex items-center gap-2"><OdznakaInstalatora i={i} /><Demo /></div>} /></div>
      <KomunikatDemo />
      <div className="mt-6 flex flex-wrap gap-3">
        <PrzyciskDemo>Aktywuj</PrzyciskDemo>
        <PrzyciskDemo drugi>Wstrzymaj</PrzyciskDemo>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="karta p-5">
          <h2 className="text-lg">Obszar i oferta</h2>
          <dl className="mt-3 grid grid-cols-[150px_1fr] gap-y-2 text-sm">
            <dt className="text-pomocniczy">Województwa</dt><dd>{i.wojewodztwa.join(", ") || "—"}</dd>
            <dt className="text-pomocniczy">Powiaty</dt><dd>{i.powiaty.join(", ") || "—"}</dd>
            <dt className="text-pomocniczy">Kategorie</dt><dd>{i.kategorie.map((k) => kategoria(k)?.nazwa ?? k).join(", ")}</dd>
            <dt className="text-pomocniczy">Sposób odbioru</dt><dd>{i.odbior}</dd>
            <dt className="text-pomocniczy">Średni czas reakcji</dt><dd>{i.sredniCzasReakcjiMin == null ? "brak danych" : `${i.sredniCzasReakcjiMin} min`}</dd>
            <dt className="text-pomocniczy">Zapytania</dt><dd>{jegoZapytania.length}</dd>
          </dl>
        </section>
        <section className="karta p-5">
          <h2 className="text-lg">Certyfikaty</h2>
          {i.certyfikaty.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Brak dodanych certyfikatów.</p> : (
            <ul className="mt-3 space-y-2 text-sm">{i.certyfikaty.map((c) => <li key={c.nazwa}>{c.nazwa} – ważny do {data(c.wazneDo)} {dniDo(c.wazneDo) <= 30 && <Odznaka rodzaj="blad">wygasa za {dniDo(c.wazneDo)} dni</Odznaka>}</li>)}</ul>
          )}
        </section>
        <section className="karta p-5 lg:col-span-2">
          <h2 className="text-lg">Weryfikacja NIP</h2>
          <p className="mt-2 text-sm">NIP: {i.nip} <Odznaka rodzaj="weryfikacja">pokazowo</Odznaka></p>
          <p className="mt-1 text-sm text-pomocniczy">Sprawdzenie w białej liście VAT – w fazie B.</p>
          <div className="mt-3"><PrzyciskDemo drugi>Sprawdź NIP</PrzyciskDemo></div>
        </section>
      </div>
    </>
  );
}
