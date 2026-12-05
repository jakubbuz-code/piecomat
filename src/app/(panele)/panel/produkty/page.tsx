import Link from "next/link";
import { Demo, DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo } from "@/components/panel/nadzor/Wspolne";
import { kategoria, produkty } from "@/lib/demo/katalog";
import { kw, kwota } from "@/lib/format";

export default function Produkty() {
  return (
    <>
      <TytulPanelu tytul="Produkty" opis={`${produkty.length} produktów w katalogu`} akcje={<Demo />} />
      <KomunikatDemo />
      <div className="mt-4">
        <Tabela naglowki={["Producent", "Model", "Kategoria", "Klasa", "Moc", "Cena brutto", "Lista ZUM", "Status", ""]}>
          {produkty.map((p) => (
            <tr key={p.slug}>
              <td className="px-4 py-3">{p.producent}</td>
              <td className="px-4 py-3 font-semibold">{p.model} {p.demo && <Demo />}</td>
              <td className="px-4 py-3">{kategoria(p.kategoria)?.nazwa ?? p.kategoria}</td>
              <td className="px-4 py-3">{p.klasa ?? "—"}</td>
              <td className="px-4 py-3 whitespace-nowrap">{kw(p.mocKw)}</td>
              <td className="px-4 py-3 whitespace-nowrap">{kwota(p.cenaBrutto, "brak ceny")}</td>
              <td className="px-4 py-3">{p.listaZum === "tak" ? <Odznaka rodzaj="zum">ZUM</Odznaka> : p.listaZum === "nie" ? "nie" : "nieznane"}</td>
              <td className="px-4 py-3">{p.status === "do_weryfikacji" ? <DoWeryfikacji /> : <Odznaka rodzaj="partner">zweryfikowane</Odznaka>}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/produkty/${p.slug}`}>Edytuj</Link></td>
            </tr>
          ))}
        </Tabela>
      </div>
    </>
  );
}
