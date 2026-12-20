import Link from "next/link";
import { etykietaRokuBudowy, etykietaTerminu, etykietaWersji } from "@/lib/etykiety";
import { notFound } from "next/navigation";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaStatusu, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { instalator, instalatorzy, zapytanie } from "@/lib/demo/operacje";
import { kategoria, produkt } from "@/lib/demo/katalog";
import { dataGodzina, kw, kwota } from "@/lib/format";
import { bazaDostepna } from "@/lib/db";
import { SzczegolyZapytaniaZBazy } from "@/components/panel/nadzor/SzczegolyZapytaniaZBazy";

const statusDost = { dostarczone: "partner", blad: "blad", ponawiane: "weryfikacja", w_kolejce: "weryfikacja", mail_awaryjny: "weryfikacja" } as const;

export default async function SzczegolyZapytania({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (bazaDostepna() && id.startsWith("PCM-")) {
    const zBazy = await SzczegolyZapytaniaZBazy({ numer: decodeURIComponent(id) });
    if (zBazy) return zBazy;
  }
  const z = zapytanie(id);
  if (!z) notFound();
  const p = z.produkt ? produkt(z.produkt) : null;
  const inst = instalator(z.instalatorId);
  return (
    <>
      <Link href="/panel/zapytania" className="link text-sm">← Wszystkie zapytania</Link>
      <div className="mt-3"><TytulPanelu tytul={z.numer} opis={`Utworzono ${dataGodzina(z.utworzono)}`} akcje={<div className="flex items-center gap-2"><OdznakaStatusu status={z.status} /><Demo /></div>} /></div>
      <KomunikatDemo />
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="karta p-5">
          <h2 className="text-lg">Dane domu</h2>
          <dl className="mt-3 grid grid-cols-[150px_1fr] gap-y-2 text-sm">
            <dt className="text-pomocniczy">Klient</dt><dd>{z.klient.imie}, {z.klient.telefon}{z.klient.email ? `, ${z.klient.email}` : ""}</dd>
            <dt className="text-pomocniczy">Lokalizacja</dt><dd>{z.kodPocztowy}, {z.gmina}, powiat {z.powiat}, {z.wojewodztwo}</dd>
            <dt className="text-pomocniczy">Metraż</dt><dd>{z.metraz} m²</dd>
            <dt className="text-pomocniczy">Rok budowy</dt><dd>{etykietaRokuBudowy(z.rokBudowy)}</dd>
            <dt className="text-pomocniczy">Termin</dt><dd>{etykietaTerminu(z.termin)}</dd>
            <dt className="text-pomocniczy">Zdjęcia</dt><dd>{z.zdjecia}</dd>
            <dt className="text-pomocniczy">Źródło</dt><dd>{z.zrodlo}</dd>
          </dl>
        </section>
        <section className="karta p-5">
          <h2 className="text-lg">Wynik i zestaw</h2>
          <dl className="mt-3 grid grid-cols-[150px_1fr] gap-y-2 text-sm">
            <dt className="text-pomocniczy">Kategoria</dt><dd>{kategoria(z.kategoria)?.nazwa ?? z.kategoria}</dd>
            <dt className="text-pomocniczy">Zapotrzebowanie</dt><dd>{kw(z.zapotrzebowanieKw)}</dd>
            <dt className="text-pomocniczy">Wersja zestawu</dt><dd>{etykietaWersji(z.wersja, "—")}</dd>
            <dt className="text-pomocniczy">Produkt</dt><dd>{p ? <Link className="link" href={`/panel/produkty/${p.slug}`}>{p.producent} {p.model}</Link> : "brak – do doboru po kontakcie"}</dd>
            <dt className="text-pomocniczy">Użyty cennik</dt><dd>{z.cennik}</dd>
            <dt className="text-pomocniczy">Wycena brutto</dt><dd className="font-semibold">{kwota(z.wycenaBrutto)}</dd>
            <dt className="text-pomocniczy">Instalator</dt><dd>{inst ? <Link className="link" href={`/panel/instalatorzy/${inst.id}`}>{inst.nazwa}</Link> : "—"}</dd>
          </dl>
        </section>
        <section className="karta p-5">
          <h2 className="text-lg">Zgody <Demo /></h2>
          <ul className="mt-3 space-y-1 text-sm">
            <li>Przetwarzanie danych do kontaktu w sprawie zapytania – udzielona</li>
            <li>Przekazanie danych wybranemu instalatorowi – udzielona</li>
            <li>Kontakt telefoniczny / SMS – udzielona</li>
            <li>Komunikacja marketingowa – nie udzielona</li>
          </ul>
        </section>
        <section className="karta p-5">
          <h2 className="text-lg">Zgłoszenie niepoprawnego zapytania</h2>
          <p className="mt-1 text-sm text-pomocniczy">Oznacz zapytanie jako błędne, testowe lub zduplikowane.</p>
          <div className="mt-3"><label className="etykieta" htmlFor="powod">Powód</label>
            <select id="powod" className="pole" defaultValue="">
              <option value="" disabled>Wybierz powód</option><option>Duplikat</option><option>Dane testowe / spam</option><option>Błędny numer telefonu</option><option>Poza obszarem działania</option>
            </select></div>
          <div className="mt-3"><PrzyciskDemo drugi>Zgłoś jako niepoprawne</PrzyciskDemo></div>
        </section>
      </div>
      <Sekcja tytul="Log dostarczenia">
        <Tabela naglowki={["Kanał", "Status", "Próba", "Czas", "Kiedy"]}>
          {z.dostarczenia.map((d, i) => (
            <tr key={i}>
              <td className="px-4 py-3">{d.kanal}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={statusDost[d.status]}>{d.status.replace("_", " ")}</Odznaka></td>
              <td className="px-4 py-3">{d.proba}</td>
              <td className="px-4 py-3">{d.ms == null ? "—" : `${d.ms} ms`}</td>
              <td className="px-4 py-3">{dataGodzina(d.kiedy)}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Przydziel ręcznie" opis="Wybierz aktywnego instalatora. Zmiana nie jest zapisywana w wersji pokazowej.">
        <form className="karta flex flex-wrap items-end gap-3 p-5">
          <div className="min-w-60 flex-1"><label className="etykieta" htmlFor="inst">Instalator</label>
            <select id="inst" className="pole" defaultValue={z.instalatorId ?? ""}>
              <option value="">— wybierz —</option>
              {instalatorzy.map((i) => <option key={i.id} value={i.id} disabled={!i.aktywny || i.wstrzymany}>{i.nazwa} ({i.miasto}){!i.aktywny || i.wstrzymany ? " – nieaktywny" : ""}</option>)}
            </select></div>
          <PrzyciskDemo>Przydziel ręcznie</PrzyciskDemo>
        </form>
      </Sekcja>
    </>
  );
}
