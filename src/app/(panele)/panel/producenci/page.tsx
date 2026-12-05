import { Demo } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, SwiatloLicencji } from "@/components/panel/nadzor/Wspolne";
import { produkty } from "@/lib/demo/katalog";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import type { Licencja } from "@/lib/typy";
import Link from "next/link";
import { bazaDostepna, db } from "@/lib/db";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { LICENCJE } from "@/lib/produkty/dokumenty";
import { licencjaZBazy } from "@/lib/katalog/mapowanie";
import { zapiszProducenta, zmienLicencjeGrafiki } from "./akcje";

const waga: Record<Licencja, number> = { zielony: 0, zolty: 1, czerwony: 2 };
const najgorsza = (l: Licencja[]): Licencja => (l.length === 0 ? "czerwony" : l.reduce((a, b) => (waga[b] > waga[a] ? b : a)));

export const dynamic = "force-dynamic";

async function ProducenciDemo() {
  const regulySchematow = await schematyDoDoboru();
  const nazwy = [...new Set(produkty.map((p) => p.producent))];
  return (
    <>
      <TytulPanelu tytul="Producenci i licencje" opis="Status licencji: najgorszy status spośród zdjęć produktów (lub schematów). Brak licencji = czerwony." akcje={<Demo />} />
      <KomunikatDemo />
      <div className="mt-4">
        <Tabela naglowki={["Producent", "Produkty", "Licencja zdjęć", "Licencja schematów", "Schematy"]}>
          {nazwy.map((n) => {
            const pr = produkty.filter((p) => p.producent === n);
            const sch = regulySchematow.filter((r) => r.producent === n);
            return (
              <tr key={n}>
                <td className="px-4 py-3 font-semibold">{n} {pr.every((p) => p.demo) && <Demo />}</td>
                <td className="px-4 py-3">{pr.length}</td>
                <td className="px-4 py-3"><SwiatloLicencji licencja={najgorsza(pr.map((p) => p.licencjaZdjec))} /></td>
                <td className="px-4 py-3"><SwiatloLicencji licencja={najgorsza(sch.map((r) => r.zrodlo.licencja))} /></td>
                <td className="px-4 py-3">{sch.length}</td>
              </tr>
            );
          })}
        </Tabela>
      </div>
    </>
  );
}

function WyborLicencji({ nazwa, domyslna, id }: { nazwa: string; domyslna: string; id: string }) {
  return <select id={id} name={nazwa} className="pole min-h-10" defaultValue={domyslna}>{Object.entries(LICENCJE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;
}

export default async function Producenci() {
  if (!bazaDostepna()) return <ProducenciDemo />;
  const [producenci, schematy, grafiki] = await Promise.all([
    db().producent.findMany({ orderBy: { nazwa: "asc" }, include: { _count: { select: { produkty: true } }, produkty: { select: { _count: { select: { dokumenty: true } } } } } }),
    schematyDoDoboru(),
    db().grafika.findMany({ orderBy: [{ licencja: "desc" }, { data: "desc" }], include: { produkt: { select: { slug: true, model: true, producent: { select: { nazwa: true } } } } } }),
  ]);
  return (
    <>
      <TytulPanelu tytul="Producenci i licencje" opis="Status licencji producenta na zdjęcia i schematy oraz zatwierdzanie pojedynczych grafik. Publicznie wyświetlamy tylko status zielony (zasada 7)." />
      <div className="mt-4">
        <Tabela naglowki={["Producent", "Produkty", "Dokumenty", "Schematy (reguły)", "Licencje i zgoda"]}>
          {producenci.map((p) => {
            const dok = p.produkty.reduce((a, x) => a + x._count.dokumenty, 0);
            const sch = schematy.filter((r) => r.producent === p.nazwa).length;
            return (
              <tr key={p.id} className="align-top">
                <td className="px-4 py-3 font-semibold">{p.nazwa}{p.strona && <a className="link block text-xs font-normal" href={p.strona} target="_blank" rel="noopener noreferrer">strona</a>}</td>
                <td className="px-4 py-3"><Link className="link" href={`/panel/produkty`}>{p._count.produkty}</Link></td>
                <td className="px-4 py-3">{dok || <span className="text-amber-900">brak</span>}</td>
                <td className="px-4 py-3">{sch}</td>
                <td className="px-4 py-3">
                  <div className="mb-2 flex flex-wrap gap-4"><span>zdjęcia: <SwiatloLicencji licencja={licencjaZBazy(p.licencjaZdjec)} /></span><span>schematy: <SwiatloLicencji licencja={licencjaZBazy(p.licencjaSchematow)} /></span></div>
                  <details><summary className="link cursor-pointer text-sm">Zmień</summary>
                    <FormularzAkcji akcja={zapiszProducenta.bind(null, p.id)} przycisk="Zapisz" drugi className="mt-2 grid gap-2">
                      <label className="etykieta" htmlFor={`lz-${p.id}`}>Licencja zdjęć</label><WyborLicencji id={`lz-${p.id}`} nazwa="licencjaZdjec" domyslna={p.licencjaZdjec} />
                      <label className="etykieta" htmlFor={`ls-${p.id}`}>Licencja schematów</label><WyborLicencji id={`ls-${p.id}`} nazwa="licencjaSchematow" domyslna={p.licencjaSchematow} />
                      <label className="etykieta" htmlFor={`nz-${p.id}`}>Notatka o zgodzie</label><textarea id={`nz-${p.id}`} name="notatkaZgody" className="pole py-2" rows={2} defaultValue={p.notatkaZgody ?? ""} />
                      <label className="etykieta" htmlFor={`st-${p.id}`}>Strona producenta</label><input id={`st-${p.id}`} name="strona" className="pole" defaultValue={p.strona ?? ""} />
                    </FormularzAkcji>
                  </details>
                </td>
              </tr>
            );
          })}
        </Tabela>
      </div>
      <div id="grafiki">
        <Sekcja tytul={`Grafiki produktów (${grafiki.length})`} opis="Zielony = grafika widoczna na karcie produktu. Zielony wymaga notatki o zgodzie (kto, kiedy, zakres). Grafiki dodajesz w edycji produktu.">
          <Tabela naglowki={["Produkt", "Grafika", "Właściciel", "Status i decyzja"]}>
            {grafiki.length === 0 && <tr><td colSpan={4} className="px-4 py-4 text-pomocniczy">Brak grafik.</td></tr>}
            {grafiki.map((g) => (
              <tr key={g.id} className="align-top">
                <td className="px-4 py-3">{g.produkt ? <Link className="link" href={`/panel/produkty/${g.produkt.slug}`}>{g.produkt.producent.nazwa} {g.produkt.model}</Link> : "—"}</td>
                <td className="max-w-xs truncate px-4 py-3"><a className="link" href={g.url} target="_blank" rel="noopener noreferrer">{g.url}</a></td>
                <td className="px-4 py-3">{g.wlasciciel ?? "brak danych"}</td>
                <td className="px-4 py-3">
                  <SwiatloLicencji licencja={licencjaZBazy(g.licencja)} />
                  <FormularzAkcji akcja={zmienLicencjeGrafiki.bind(null, g.id)} przycisk="Zapisz status" drugi className="mt-2 grid gap-2">
                    <WyborLicencji id={`gl-${g.id}`} nazwa="licencja" domyslna={g.licencja} />
                    <input name="notatka" className="pole" defaultValue={g.notatka ?? ""} placeholder="notatka o zgodzie" aria-label="Notatka o zgodzie" />
                  </FormularzAkcji>
                </td>
              </tr>
            ))}
          </Tabela>
        </Sekcja>
      </div>
    </>
  );
}
