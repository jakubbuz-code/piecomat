import Link from "next/link";
import { notFound } from "next/navigation";
import { Demo, DoWeryfikacji } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PrzyciskDemo, Sekcja, SwiatloLicencji } from "@/components/panel/nadzor/Wspolne";
import { atrybutyKategorii, kategorie, produkt } from "@/lib/demo/katalog";
import { bazaDostepna } from "@/lib/db";
import { EdycjaZBazy } from "./EdycjaZBazy";

const poziomy = [["musi", "musi"], ["powinno", "powinno"], ["nie_dotyczy", "nie dotyczy"], ["do_weryfikacji", "do weryfikacji"]] as const;
const tn = ["tak", "nie", "nieznane"] as const;

function Pole({ id, etykieta, wartosc, typ = "text" }: { id: string; etykieta: string; wartosc?: string | number | null; typ?: string }) {
  return <div><label className="etykieta" htmlFor={id}>{etykieta}</label><input id={id} name={id} type={typ} className="pole" defaultValue={wartosc ?? ""} placeholder="brak danych" /></div>;
}

export default async function EdycjaProduktu({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (bazaDostepna()) {
    const zBazy = await EdycjaZBazy({ slug });
    if (zBazy) return zBazy;
  }
  const p = produkt(slug);
  if (!p) notFound();
  const atrybuty = atrybutyKategorii[p.kategoria] ?? [];
  return (
    <>
      <Link href="/panel/produkty" className="link text-sm">← Produkty</Link>
      <div className="mt-3"><TytulPanelu tytul={`${p.producent} ${p.model}`} opis="Edycja produktu" akcje={<div className="flex items-center gap-2">{p.status === "do_weryfikacji" && <DoWeryfikacji />}{p.demo && <Demo />}</div>} /></div>
      <KomunikatDemo>W wersji pokazowej zmiany nie są zapisywane. Przyciski „Zapisz” i „Zatwierdź (nadzór)” nic nie wysyłają.</KomunikatDemo>
      <form className="mt-6 space-y-8">
        <section className="karta p-5">
          <h2 className="text-lg">Pola wspólne</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Pole id="producent" etykieta="Producent" wartosc={p.producent} />
            <Pole id="model" etykieta="Model" wartosc={p.model} />
            <div><label className="etykieta" htmlFor="kategoria">Kategoria</label>
              <select id="kategoria" className="pole" defaultValue={p.kategoria}>{kategorie.map((k) => <option key={k.slug} value={k.slug}>{k.nazwa}</option>)}</select>
              {p.kategoriaDoWeryfikacji && <p className="mt-1 text-xs text-amber-800">Kategoria do weryfikacji.</p>}</div>
            <div><label className="etykieta" htmlFor="klasa">Klasa</label>
              <select id="klasa" className="pole" defaultValue={p.klasa ?? ""}><option value="">brak danych</option><option value="budzet">budżet</option><option value="srednia">średnia</option><option value="premium">premium</option></select></div>
            <Pole id="moc" etykieta="Moc znamionowa (kW)" wartosc={p.mocKw} typ="number" />
            <Pole id="zakres" etykieta="Zakres mocy (kW)" wartosc={p.zakresMocy ? `${p.zakresMocy[0]}–${p.zakresMocy[1]}` : null} />
            <Pole id="cena" etykieta="Cena brutto (zł)" wartosc={p.cenaBrutto} typ="number" />
            <Pole id="zrodlo" etykieta="Źródło ceny" wartosc={p.zrodloCeny} />
            <Pole id="gwarancja" etykieta="Gwarancja (lata)" wartosc={p.gwarancjaLata} typ="number" />
            {([["listaZum", "Lista ZUM", p.listaZum], ["ekoprojekt", "Ekoprojekt", p.ekoprojekt], ["wymaga3Faz", "Wymaga 3 faz", p.wymaga3Faz]] as const).map(([id, e, w]) => (
              <div key={id}><label className="etykieta" htmlFor={id}>{e}</label><select id={id} className="pole" defaultValue={w}>{tn.map((t) => <option key={t}>{t}</option>)}</select></div>
            ))}
          </div>
          <div className="mt-4"><label className="etykieta" htmlFor="opis">Opis</label><textarea id="opis" className="pole py-3" rows={3} defaultValue={p.opis ?? ""} placeholder="brak danych" /></div>
        </section>

        <section className="karta p-5">
          <h2 className="text-lg">Atrybuty kategorii</h2>
          {atrybuty.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Brak zdefiniowanych atrybutów dla tej kategorii.</p> : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {atrybuty.map((a) => <Pole key={a.klucz} id={`atr-${a.klucz}`} etykieta={`${a.etykieta}${a.jednostka ? ` (${a.jednostka})` : ""}`} wartosc={p.atrybuty[a.klucz] == null ? null : String(p.atrybuty[a.klucz])} />)}
            </div>
          )}
        </section>

        <section className="karta p-5">
          <h2 className="text-lg">Wymagania kominowe</h2>
          <p className="mt-1 text-sm text-pomocniczy">Wartość tylko z dokumentu producenta. Brak źródła = „do weryfikacji”.</p>
          <div className="mt-4 space-y-4">
            {p.wymogiKominowe.map((w) => (
              <fieldset key={w.klucz} className="rounded-xl border border-popiol p-4">
                <legend className="px-2 text-sm font-semibold">{w.etykieta}</legend>
                <div className="grid gap-3 md:grid-cols-6">
                  <div className="md:col-span-2"><label className="etykieta" htmlFor={`k-${w.klucz}-w`}>Wartość</label><input id={`k-${w.klucz}-w`} className="pole" defaultValue={w.wartosc ?? ""} placeholder="brak danych" /></div>
                  <div><label className="etykieta" htmlFor={`k-${w.klucz}-p`}>Poziom</label><select id={`k-${w.klucz}-p`} className="pole" defaultValue={w.poziom}>{poziomy.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select></div>
                  <div className="md:col-span-1"><label className="etykieta" htmlFor={`k-${w.klucz}-u`}>source_url</label><input id={`k-${w.klucz}-u`} className="pole" defaultValue={w.zrodlo?.url ?? ""} /></div>
                  <div><label className="etykieta" htmlFor={`k-${w.klucz}-s`}>Strona</label><input id={`k-${w.klucz}-s`} type="number" className="pole" defaultValue={w.zrodlo?.strona ?? ""} /></div>
                  <div><label className="etykieta" htmlFor={`k-${w.klucz}-d`}>Data</label><input id={`k-${w.klucz}-d`} type="date" className="pole" defaultValue={w.zrodlo?.data ?? ""} /></div>
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        <section className="karta p-5">
          <h2 className="text-lg">Dokumenty</h2>
          {p.dokumenty.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Brak dokumentów (karta techniczna, DTR, certyfikaty).</p> : (
            <ul className="mt-3 space-y-1 text-sm">{p.dokumenty.map((d) => <li key={d.nazwa}><strong>{d.rodzaj}:</strong> {d.nazwa} – {d.url ?? "brak adresu URL"}</li>)}</ul>
          )}
          <div className="mt-3"><PrzyciskDemo drugi>Dodaj dokument</PrzyciskDemo></div>
        </section>

        <section className="karta p-5">
          <h2 className="text-lg">Licencja zdjęć</h2>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <SwiatloLicencji licencja={p.licencjaZdjec} pelna />
            <select aria-label="Licencja zdjęć" className="pole max-w-60" defaultValue={p.licencjaZdjec}><option value="zielony">zielony</option><option value="zolty">żółty</option><option value="czerwony">czerwony</option></select>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <PrzyciskDemo>Zapisz</PrzyciskDemo>
          <PrzyciskDemo drugi>Zatwierdź (nadzór)</PrzyciskDemo>
        </div>
      </form>
      <Sekcja tytul="Uwaga"><p className="text-sm text-pomocniczy">Zatwierdzenie przez nadzór zmienia status z „do weryfikacji” na „zweryfikowane” i udostępnia produkt w doborze.</p></Sekcja>
    </>
  );
}
