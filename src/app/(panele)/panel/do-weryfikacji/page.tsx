import Link from "next/link";
import { Demo, DoWeryfikacji } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { kategoria, produkty } from "@/lib/demo/katalog";
import { bazaDostepna } from "@/lib/db";
import { listaDoWeryfikacji, sumaBrakow } from "@/lib/doWeryfikacji/serwer";

export const dynamic = "force-dynamic";

/** Zbiorcza lista braków z bazy (zasada nadrzędna: brak danych = „do weryfikacji”, nigdy zgadywanie). */
export default async function DoWeryfikacjiStrona() {
  if (!bazaDostepna()) return <DoWeryfikacjiDemo />;
  const grupy = await listaDoWeryfikacji();
  const otwarte = grupy.filter((g) => g.liczba > 0);
  return (
    <>
      <TytulPanelu tytul="Do weryfikacji" opis={`${sumaBrakow(grupy)} braków w ${otwarte.length} obszarach. Każdy brak jest na stronie publicznej oznaczony „do weryfikacji” albo „wycena po kontakcie”.`} />
      <Sekcja tytul="Podsumowanie">
        <Tabela naglowki={["Obszar", "Braki", "Czeka na", ""]}>
          {grupy.map((g) => (
            <tr key={g.klucz}>
              <td className="px-4 py-3 font-semibold">{g.tytul}</td>
              <td className="px-4 py-3">{g.liczba > 0 ? <span className="inline-flex items-center gap-2">{g.liczba} <DoWeryfikacji /></span> : "brak"}</td>
              <td className="px-4 py-3 text-sm text-pomocniczy">{g.liczba > 0 ? g.czekaNa : "—"}</td>
              <td className="px-4 py-3"><Link className="link" href={g.href}>Przejdź</Link></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      {otwarte.map((g) => (
        <Sekcja key={g.klucz} tytul={`${g.tytul} (${g.liczba})`} opis={g.opis}>
          {g.pozycje.length > 0 && (
            <Tabela naglowki={["Pozycja", "Szczegóły", ""]}>
              {g.pozycje.map((x, i) => (
                <tr key={`${x.nazwa}-${i}`}>
                  <td className="px-4 py-3">{x.nazwa} {x.demo && <Demo />}</td>
                  <td className="px-4 py-3 text-sm text-pomocniczy">{x.szczegol ?? ""}</td>
                  <td className="px-4 py-3">{x.href && <Link className="link" href={x.href}>Uzupełnij</Link>}</td>
                </tr>
              ))}
            </Tabela>
          )}
          {g.pozycje.length < g.liczba && <p className="mt-2 text-sm text-pomocniczy">Pokazano {g.pozycje.length} z {g.liczba}. <Link className="link" href={g.href}>Pełna lista</Link></p>}
        </Sekcja>
      ))}
    </>
  );
}

function DoWeryfikacjiDemo() {
  const lista = produkty.filter((p) => p.status === "do_weryfikacji");
  const kat = produkty.filter((p) => p.kategoriaDoWeryfikacji);
  const komin = lista.map((p) => ({ p, n: p.wymogiKominowe.filter((w) => w.poziom === "do_weryfikacji").length })).filter((x) => x.n > 0);
  return (
    <>
      <TytulPanelu tytul="Do weryfikacji" opis="Produkty z danych startowych (tylko nazwy) oraz wymagania kominowe bez źródła." akcje={<Demo />} />
      <KomunikatDemo />
      <Sekcja tytul={`Produkty do weryfikacji (${lista.length})`}>
        <Tabela naglowki={["Producent", "Model", "Kategoria", "Parametry", ""]}>
          {lista.map((p) => (
            <tr key={p.slug}>
              <td className="px-4 py-3">{p.producent}</td>
              <td className="px-4 py-3 font-semibold">{p.model} {p.demo && <Demo />}</td>
              <td className="px-4 py-3">{kategoria(p.kategoria)?.nazwa ?? p.kategoria}</td>
              <td className="px-4 py-3">{p.demo ? "pokazowe, niezatwierdzone" : "brak parametrów"}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/produkty/${p.slug}`}>Uzupełnij</Link></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul={`Kategoria do weryfikacji (${kat.length})`} opis="Przypisanie kategorii wymaga potwierdzenia nadzoru technicznego.">
        <Tabela naglowki={["Producent", "Model", "Przypisana kategoria", "Status"]}>
          {kat.map((p) => (
            <tr key={p.slug}>
              <td className="px-4 py-3">{p.producent}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/produkty/${p.slug}`}>{p.model}</Link></td>
              <td className="px-4 py-3">{kategoria(p.kategoria)?.nazwa}</td>
              <td className="px-4 py-3"><DoWeryfikacji /></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Wymagania kominowe do weryfikacji" opis="Liczba pozycji bez źródła (url, strona, data) na produkt.">
        <Tabela naglowki={["Produkt", "Pozycje do weryfikacji"]}>
          {komin.map(({ p, n }) => (
            <tr key={p.slug}>
              <td className="px-4 py-3"><Link className="link" href={`/panel/produkty/${p.slug}`}>{p.producent} {p.model}</Link></td>
              <td className="px-4 py-3">{n} z {p.wymogiKominowe.length}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
