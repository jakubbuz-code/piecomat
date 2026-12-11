import Link from "next/link";
import { notFound } from "next/navigation";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { WczytajFeed } from "@/components/panel/WczytajFeed";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina, kwota } from "@/lib/format";
import { czyAktualna, etykietaDostepnosci } from "@/lib/gdzieKupic/oferty";
import { FEED_CSV_KOLUMNY } from "@/lib/gdzieKupic/feed";
import { kluczCeneo } from "@/lib/gdzieKupic/ceneo";
import { LIMIT_FEEDU } from "@/lib/gdzieKupic/serwer";
import { pobierzZAdresu, pobierzZCeneo, przelaczOferte, zapiszZrodlo } from "../akcje";
import { etykietaRodzaju, PolaZrodla } from "../PolaZrodla";

export default async function ZrodloOfertPanel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!bazaDostepna()) return <KomunikatDemo>Panel ofert wymaga bazy danych.</KomunikatDemo>;
  const z = await db().zrodloOfert.findUnique({ where: { id } });
  if (!z) notFound();
  const [oferty, importy, wszystkich] = await Promise.all([
    db().ofertaSklepu.findMany({ where: { zrodloId: id }, orderBy: [{ aktywna: "desc" }, { aktualizacja: "desc" }], take: 200, include: { produkt: { select: { slug: true, model: true, producent: { select: { nazwa: true } } } }, _count: { select: { klikniecia: true } } } }),
    db().importOfert.findMany({ where: { zrodloId: id }, orderBy: { utworzono: "desc" }, take: 10 }),
    db().ofertaSklepu.count({ where: { zrodloId: id } }),
  ]);
  const teraz = new Date();
  return (
    <>
      <TytulPanelu tytul={z.sklep} opis={`${etykietaRodzaju[z.rodzaj]}${z.program ? ` · ${z.program}` : ""}`} akcje={<div className="flex items-center gap-2">{z.demo && <Demo />}<Link href="/panel/gdzie-kupic" className="link text-sm">← wszystkie sklepy</Link></div>} />

      {(z.rodzaj === "FEED_XML" || z.rodzaj === "FEED_CSV") && (
        <Sekcja tytul="Aktualizacja ofert z feedu" opis="Dopasowanie po EAN, potem po kodzie producenta. Pozycje bez dopasowania trafiają do kolejki. Oferty, których nie ma w nowym pliku, znikają ze strony.">
          <div className="karta space-y-5 p-5">
            <WczytajFeed zrodloId={z.id} limitMb={LIMIT_FEEDU / 1024 / 1024} />
            {z.adresFeedu && (
              <div className="border-t border-ramka pt-4">
                <FormularzAkcji akcja={pobierzZAdresu.bind(null, z.id)} przycisk="Pobierz teraz z adresu feedu" drugi>
                  <p className="text-sm text-pomocniczy">Adres: <span className="break-all">{z.adresFeedu}</span>. Automatycznie: cron <code>/api/cron/oferty</code>.</p>
                </FormularzAkcji>
              </div>
            )}
            <details className="text-sm"><summary className="link cursor-pointer">Formaty plików</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-pomocniczy">
                <li><strong>Ceneo XML</strong>: <code>&lt;o id url price avail&gt;</code>, nazwa w <code>&lt;name&gt;</code>, EAN i kod w <code>&lt;attrs&gt;&lt;a name=&quot;EAN&quot;&gt;</code> / <code>Kod_producenta</code>.</li>
                <li><strong>Google Merchant</strong>: <code>g:id, g:gtin, g:mpn, g:price (g:sale_price), g:link, g:availability, g:shipping/g:price</code>.</li>
                <li><strong>CSV</strong> (nagłówek): <code>{FEED_CSV_KOLUMNY.join(";")}</code>. Wymagane: cena_brutto, url oraz id, ean albo kod_producenta.</li>
              </ul>
            </details>
          </div>
        </Sekcja>
      )}

      {z.rodzaj === "CENEO_API" && (
        <Sekcja tytul="Ceneo Program Partnerski">
          <div className="karta space-y-3 p-5">
            <p className="text-sm">{kluczCeneo() ? "Klucz API jest ustawiony." : "Brak klucza API (CENEO_KLUCZ_API). Ceneo wydaje klucz po akceptacji działającej strony w programie partnerskim."} Adapter jest atrapą do czasu otrzymania dokumentacji API wydawcy.</p>
            <FormularzAkcji akcja={pobierzZCeneo.bind(null, z.id)} przycisk="Pobierz oferty z Ceneo" drugi />
          </div>
        </Sekcja>
      )}

      <Sekcja tytul={`Oferty (${wszystkich})`} opis="Na stronie widać tylko aktywne i aktualne oferty, posortowane po cenie.">
        <Tabela naglowki={["Model", "Cena brutto", "Dostępność", "Aktualizacja", "Kliknięcia", "Na stronie", ""]}>
          {oferty.map((o) => {
            const widoczna = o.aktywna && z.aktywne && czyAktualna({ aktualizacja: o.aktualizacja, waznoscGodzin: z.waznoscGodzin, dostepnosc: o.dostepnosc }, teraz);
            return (
              <tr key={o.id}>
                <td className="px-4 py-3"><Link href={`/produkty/${o.produkt.slug}#gdzie-kupic`} className="link">{o.produkt.producent.nazwa} {o.produkt.model}</Link> {o.demo && <Demo />}</td>
                <td className="px-4 py-3">{kwota(o.cenaBrutto.toNumber())}</td>
                <td className="px-4 py-3">{etykietaDostepnosci[o.dostepnosc]}</td>
                <td className="px-4 py-3">{dataGodzina(o.aktualizacja)}</td>
                <td className="px-4 py-3">{o._count.klikniecia}</td>
                <td className="px-4 py-3">{widoczna ? <Odznaka rodzaj="ok">widoczna</Odznaka> : <Odznaka>{!o.aktywna ? "wyłączona" : "nieaktualna"}</Odznaka>}</td>
                <td className="px-4 py-3"><FormularzAkcji akcja={przelaczOferte.bind(null, o.id)} przycisk={o.aktywna ? "Wyłącz" : "Włącz"} drugi className="flex items-center gap-2" /></td>
              </tr>
            );
          })}
          {!oferty.length && <tr><td className="px-4 py-3 text-pomocniczy" colSpan={7}>Brak ofert. Wczytaj feed.</td></tr>}
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Ostatnie importy">
        <Tabela naglowki={["Data", "Plik", "Pozycji", "Dopasowane", "Do kolejki", "Wyłączone", "Błędy", "Kto"]}>
          {importy.map((i) => {
            const bledy = ((i.raport as { bledy?: { l: number; powod: string }[] } | null)?.bledy ?? []).slice(0, 5);
            return (
              <tr key={i.id} className="align-top">
                <td className="px-4 py-3">{dataGodzina(i.utworzono)}</td>
                <td className="px-4 py-3 break-all">{i.plikNazwa}</td>
                <td className="px-4 py-3">{i.wierszy}</td>
                <td className="px-4 py-3">{i.dopasowane}</td>
                <td className="px-4 py-3">{i.doKolejki > 0 ? <Link href={`/panel/gdzie-kupic/dopasowania?zrodlo=${z.id}`} className="link">{i.doKolejki}</Link> : 0}</td>
                <td className="px-4 py-3">{i.wylaczone}</td>
                <td className="px-4 py-3">{i.bledy}{bledy.length > 0 && <ul className="mt-1 text-xs text-pomocniczy">{bledy.map((b, n) => <li key={n}>poz. {b.l}: {b.powod}</li>)}</ul>}</td>
                <td className="px-4 py-3">{i.utworzyl}</td>
              </tr>
            );
          })}
          {!importy.length && <tr><td className="px-4 py-3 text-pomocniczy" colSpan={8}>Brak importów.</td></tr>}
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Ustawienia sklepu">
        <div className="karta p-5">
          <FormularzAkcji akcja={zapiszZrodlo.bind(null, z.id)} przycisk="Zapisz ustawienia">
            <PolaZrodla z={z} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="aktywne" defaultChecked={z.aktywne} className="h-4 w-4" /> Aktywne (oferty widoczne na stronie)</label>
          </FormularzAkcji>
        </div>
      </Sekcja>
    </>
  );
}
