import Link from "next/link";
import { Demo, DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo } from "@/components/panel/nadzor/Wspolne";
import { kategoria, produkty } from "@/lib/demo/katalog";
import { kw, kwota } from "@/lib/format";
import { bazaDostepna, db } from "@/lib/db";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { RODZAJE_OSPRZETU } from "@/lib/produkty/nowy";
import { dodajProdukt } from "./akcje";

function ProduktyDemo() {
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

export const dynamic = "force-dynamic";

const KLASY: Record<string, string> = { BUDZET: "budżet", SREDNIA: "średnia", PREMIUM: "premium" };

export default async function Produkty({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  if (!bazaDostepna()) return <ProduktyDemo />;
  const { f } = await searchParams;
  const [lista, kategorie] = await Promise.all([
    db().produkt.findMany({
      where: f === "osprzet" ? { jestOsprzetem: true } : f === "weryfikacja" ? { status: "DO_WERYFIKACJI" } : {},
      orderBy: [{ jestOsprzetem: "asc" }, { producent: { nazwa: "asc" } }, { model: "asc" }],
      include: { producent: true, kategoria: true, _count: { select: { ceny: true, dokumenty: true } } },
    }),
    db().kategoria.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }] }),
  ]);
  return (
    <>
      <TytulPanelu tytul="Produkty" opis={`${lista.length} pozycji w bazie. Zmiany są od razu widoczne na stronie (produkty pokazowe tylko w trybie demo).`} />
      <p className="mt-3 flex flex-wrap gap-3 text-sm">
        <Link className="link" href="/panel/produkty">Wszystkie</Link>
        <Link className="link" href="/panel/produkty?f=weryfikacja">Do weryfikacji</Link>
        <Link className="link" href="/panel/produkty?f=osprzet">Osprzęt i materiały</Link>
        <Link className="link font-semibold" href="/panel/produkty/import">Import urządzeń z pliku CSV (Excel)</Link>
      </p>
      <div className="mt-4">
        <Tabela naglowki={["Producent", "Model", "Kategoria", "Klasa", "Moc", "Ceny", "Dokumenty", "Lista ZUM", "Status", ""]}>
          {lista.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3">{p.producent.nazwa}</td>
              <td className="px-4 py-3 font-semibold">{p.model} {p.demo && <Demo />} {p.jestOsprzetem && <Odznaka>osprzęt</Odznaka>}</td>
              <td className="px-4 py-3">{p.kategoria.nazwa}</td>
              <td className="px-4 py-3">{p.klasa ? KLASY[p.klasa] : "—"}</td>
              <td className="px-4 py-3 whitespace-nowrap">{kw(p.mocNominalnaKw?.toNumber() ?? null)}</td>
              <td className="px-4 py-3">{p._count.ceny || "brak"}</td>
              <td className="px-4 py-3">{p._count.dokumenty || "brak"}</td>
              <td className="px-4 py-3">{p.listaZum === "TAK" ? <Odznaka rodzaj="zum">ZUM</Odznaka> : p.listaZum === "NIE" ? "nie" : "nieznane"}</td>
              <td className="px-4 py-3">{p.status === "DO_WERYFIKACJI" ? <DoWeryfikacji /> : p.status === "ODRZUCONE" ? <Odznaka rodzaj="blad">odrzucone</Odznaka> : <Odznaka rodzaj="partner">zweryfikowane</Odznaka>}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/produkty/${p.slug}`}>Edytuj</Link></td>
            </tr>
          ))}
        </Tabela>
      </div>
      <Sekcja tytul="Dodaj produkt" opis="Tylko nazwa i kategoria. Parametry, ceny, dokumenty i wymagania kominowe uzupełniasz w edycji – do tego czasu produkt ma status „do weryfikacji”, a strona pokazuje „brak danych” / „wycena po kontakcie”.">
        <FormularzAkcji akcja={dodajProdukt} przycisk="Dodaj produkt" className="karta grid gap-4 p-5 md:grid-cols-2">
          <div><label className="etykieta" htmlFor="producent">Producent</label><input id="producent" name="producent" className="pole" required maxLength={80} /></div>
          <div><label className="etykieta" htmlFor="model">Model</label><input id="model" name="model" className="pole" required maxLength={120} /></div>
          <div><label className="etykieta" htmlFor="kategoria">Kategoria</label><select id="kategoria" name="kategoria" className="pole" required>{kategorie.map((k) => <option key={k.id} value={k.slug}>{k.nazwa}</option>)}</select></div>
          <div className="flex items-end gap-2"><input id="osprzet" name="osprzet" type="checkbox" value="tak" className="h-5 w-5" /><label htmlFor="osprzet" className="text-sm font-semibold">Osprzęt / materiał (zasobnik, bufor, zawór, wkład kominowy…)</label></div>
          <div><label className="etykieta" htmlFor="rodzaj">Rodzaj osprzętu</label><select id="rodzaj" name="rodzaj" className="pole"><option value="">— (urządzenie)</option>{RODZAJE_OSPRZETU.map((r) => <option key={r}>{r}</option>)}</select></div>
          <div><label className="etykieta" htmlFor="klasa">Klasa</label><select id="klasa" name="klasa" className="pole"><option value="">brak danych</option><option value="BUDZET">budżet</option><option value="SREDNIA">średnia</option><option value="PREMIUM">premium</option></select></div>
          <div><label className="etykieta" htmlFor="pojemnoscL">Pojemność [l] (osprzęt, z karty produktu)</label><input id="pojemnoscL" name="pojemnoscL" inputMode="decimal" className="pole" placeholder="brak danych" /></div>
          <div><label className="etykieta" htmlFor="jednostka">Jednostka (osprzęt)</label><input id="jednostka" name="jednostka" className="pole" placeholder="szt." maxLength={10} /></div>
        </FormularzAkcji>
      </Sekcja>
    </>
  );
}
