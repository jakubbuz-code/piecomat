import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaStatusu, Pigulki } from "@/components/panel/nadzor/Wspolne";
import { etykietaStatusu, instalator, zapytania } from "@/lib/demo/operacje";
import { kategoria } from "@/lib/demo/katalog";
import { dataGodzina, kwota } from "@/lib/format";
import { ZapytaniaZBazy } from "@/components/panel/nadzor/ZapytaniaZBazy";
import { trybDemo } from "@/lib/demo/tryb";

export default async function Zapytania({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  // Poza trybem demo: tylko zapytania z bazy, bez sekcji pokazowej (AUD-032).
  if (!trybDemo()) {
    return (
      <>
        <TytulPanelu tytul="Zapytania i dostarczenia" opis="Zapytania z formularza i log dostarczeń." />
        <ZapytaniaZBazy />
      </>
    );
  }
  const statusy = Object.keys(etykietaStatusu);
  const lista = status && statusy.includes(status) ? zapytania.filter((z) => z.status === status) : zapytania;
  const uzyte = statusy.filter((s) => zapytania.some((z) => z.status === s));
  return (
    <>
      <TytulPanelu tytul="Zapytania i dostarczenia" opis={`${lista.length} z ${zapytania.length} zapytań`} akcje={<Demo />} />
      <ZapytaniaZBazy />
      <h2 className="mb-3 text-lg">Zapytania pokazowe</h2>
      <Pigulki pozycje={[{ href: "/panel/zapytania", etykieta: "Wszystkie", aktywna: !status }, ...uzyte.map((s) => ({ href: `/panel/zapytania?status=${s}`, etykieta: etykietaStatusu[s as keyof typeof etykietaStatusu], aktywna: status === s }))]} />
      <KomunikatDemo />
      <div className="mt-4">
        <Tabela naglowki={["Numer", "Data", "Status", "Region", "Kategoria", "Instalator", "Cennik", "Wycena"]}>
          {lista.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-pomocniczy">Brak zapytań w tym statusie.</td></tr>}
          {lista.map((z) => (
            <tr key={z.id}>
              <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${z.id}`}>{z.numer}</Link></td>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
              <td className="px-4 py-3"><OdznakaStatusu status={z.status} /></td>
              <td className="px-4 py-3">{z.wojewodztwo}, {z.powiat}</td>
              <td className="px-4 py-3">{kategoria(z.kategoria)?.nazwa ?? z.kategoria}</td>
              <td className="px-4 py-3">{instalator(z.instalatorId)?.nazwa ?? "—"}</td>
              <td className="px-4 py-3">{z.cennik}</td>
              <td className="px-4 py-3 whitespace-nowrap">{kwota(z.wycenaBrutto)}</td>
            </tr>
          ))}
        </Tabela>
      </div>
    </>
  );
}
