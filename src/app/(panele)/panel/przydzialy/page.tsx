import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaStatusu, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { instalator, przydzialy, zapytania } from "@/lib/demo/operacje";
import { kategoria } from "@/lib/demo/katalog";

export default function Przydzialy() {
  const kolejka = zapytania.filter((z) => z.status === "do_recznego_przydzialu");
  return (
    <>
      <TytulPanelu tytul="Przydziały" opis="Przydział województwo / powiat do instalatora z kolejnością." akcje={<Demo />} />
      <KomunikatDemo />
      <p className="mt-3 text-sm font-semibold">Powiat nadpisuje województwo: jeśli dla powiatu jest przydział, jest sprawdzany przed przydziałem na całe województwo.</p>
      <div className="mt-4">
        <Tabela naglowki={["Województwo", "Powiat", "Kolejność", "Instalator", "Status instalatora"]}>
          {przydzialy.map((p) => {
            const i = instalator(p.instalatorId);
            return (
              <tr key={p.id}>
                <td className="px-4 py-3">{p.woj}</td>
                <td className="px-4 py-3">{p.powiat ?? "całe województwo"}</td>
                <td className="px-4 py-3">{p.kolejnosc}</td>
                <td className="px-4 py-3">{i ? <Link className="link" href={`/panel/instalatorzy/${i.id}`}>{i.nazwa}</Link> : "—"}</td>
                <td className="px-4 py-3">{i ? (i.wstrzymany ? "wstrzymany" : i.aktywny ? "aktywny" : "do aktywacji") : "—"}</td>
              </tr>
            );
          })}
        </Tabela>
      </div>
      <Sekcja tytul={`Kolejka do ręcznego przydziału (${kolejka.length})`}>
        <Tabela naglowki={["Numer", "Status", "Region", "Kategoria", ""]}>
          {kolejka.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-pomocniczy">Kolejka jest pusta.</td></tr>}
          {kolejka.map((z) => (
            <tr key={z.id}>
              <td className="px-4 py-3">{z.numer}</td>
              <td className="px-4 py-3"><OdznakaStatusu status={z.status} /></td>
              <td className="px-4 py-3">{z.wojewodztwo}, {z.powiat}</td>
              <td className="px-4 py-3">{kategoria(z.kategoria)?.nazwa ?? z.kategoria}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${z.id}`}>Przydziel</Link></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Czas reakcji instalatora (moduł 15a)" opis="Po przekroczeniu limitu zapytanie wraca do przydziału kolejnemu instalatorowi.">
        <form className="karta flex flex-wrap items-end gap-4 p-5">
          <div><label className="etykieta" htmlFor="limit">Limit czasu reakcji (godziny)</label><input id="limit" type="number" className="pole w-56" placeholder="do ustalenia" /></div>
          <div><label className="etykieta" htmlFor="proby">Liczba prób przydziału</label><input id="proby" type="number" className="pole w-56" placeholder="do ustalenia" /></div>
          <PrzyciskDemo drugi>Zapisz</PrzyciskDemo>
        </form>
      </Sekcja>
    </>
  );
}
