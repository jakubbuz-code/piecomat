import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { etykietaKlasy, zMontazemOd } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { BRAK_DANYCH, DO_WERYFIKACJI, kw, kwota, lata, wartosc } from "@/lib/format";
import { Kontener, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji, ListaZum, Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";
import { etykietaPoziomu, param, tnTekst, type SP } from "@/components/porownaj/pomocnicze";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { ofertyDoKarty } from "@/lib/gdzieKupic/serwer";
import { podsumuj } from "@/lib/gdzieKupic/oferty";
import { OdCenySklepow, PasekOfert, SekcjaGdzieKupic } from "@/components/gdzieKupic/GdzieKupic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = (await pobierzKatalog()).produkt(slug);
  if (!p) return { title: "Nie znaleziono produktu" };
  return {
    title: `${p.producent} ${p.model}`,
    description: `${p.producent} ${p.model}: parametry urządzenia i wymagania producenta. Dane do weryfikacji, ranking bez wpływu reklam na wynik.`,
    // Dane demo nie są indeksowane.
    ...(p.demo ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function KartaProduktu({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const katalog = await pobierzKatalog();
  const p = katalog.produkt(slug);
  if (!p) notFound();
  const k = katalog.kategoria(p.kategoria);
  const kod = param(sp, "kod");
  const lok = await lokalizacja(kod);
  const montaz = lok ? zMontazemOd(p, lok.wojewodztwo, lok.powiat, await stawkiDoWyceny(lok.wojewodztwo), await schematyDoDoboru(), katalog) : null;
  const atrybuty = katalog.atrybutyKategorii[p.kategoria] ?? [];
  const bezParametrow = p.mocKw == null && p.cenaBrutto == null;
  const doKodu = kod && lok ? `&kod=${encodeURIComponent(kod)}` : "";
  const oferty = await ofertyDoKarty(p.slug);
  const zOfert = podsumuj(oferty);

  const parametry: [string, string][] = [
    ["Moc znamionowa", kw(p.mocKw)],
    ["Zakres mocy", p.zakresMocy ? `${p.zakresMocy[0]}–${p.zakresMocy[1]} kW` : BRAK_DANYCH],
    ["Klasa", p.klasa ? etykietaKlasy[p.klasa] : BRAK_DANYCH],
    ["Gwarancja", p.gwarancjaLata != null ? lata(p.gwarancjaLata) : BRAK_DANYCH],
    ["Ekoprojekt", tnTekst(p.ekoprojekt)],
    ["Lista ZUM", tnTekst(p.listaZum)],
    ["Wymaga zasilania 3-fazowego", tnTekst(p.wymaga3Faz)],
    ...atrybuty.map((a): [string, string] => [a.etykieta, wartosc(p.atrybuty[a.klucz] ?? null, a.jednostka)]),
  ];

  return (
    <Kontener className={`py-8 md:py-12 ${zOfert ? "pb-28 lg:pb-12" : ""}`}>
      <JsonLd dane={breadcrumbJsonLd([
        { nazwa: "Strona główna", url: "/" },
        { nazwa: "Porównywarka", url: "/porownaj" },
        ...(k ? [{ nazwa: k.nazwa, url: `/porownaj/${k.slug}` }] : []),
        { nazwa: `${p.producent} ${p.model}` },
      ])} />
      <nav aria-label="Ścieżka" className="mb-4 text-sm text-pomocniczy">
        <Link href="/porownaj" className="link">Porównywarka</Link>
        {k && <> / <Link href={`/porownaj/${k.slug}`} className="link">{k.nazwa}</Link></>}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <div className="space-y-8">
          <header>
            <div className="flex flex-wrap gap-2">
              {p.demo && <Demo />}
              {p.status === "do_weryfikacji" && <DoWeryfikacji />}
              {p.kategoriaDoWeryfikacji && <Odznaka rodzaj="weryfikacja">kategoria do weryfikacji</Odznaka>}
              {p.listaZum === "tak" && <ListaZum />}
              {p.klasa && <Odznaka>{etykietaKlasy[p.klasa]}</Odznaka>}
            </div>
            <p className="mt-3 text-sm font-semibold text-pomocniczy">{p.producent}</p>
            <h1 className="text-3xl md:text-5xl">{p.model}</h1>
            {k && <p className="mt-2 text-pomocniczy">{k.nazwa}</p>}
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div><dt className="inline text-pomocniczy">Moc: </dt><dd className="inline font-semibold">{kw(p.mocKw)}</dd></div>
              <div><dt className="inline text-pomocniczy">Gwarancja: </dt><dd className="inline font-semibold">{p.gwarancjaLata != null ? lata(p.gwarancjaLata) : BRAK_DANYCH}</dd></div>
              {p.klasa && <div><dt className="inline text-pomocniczy">Klasa: </dt><dd className="inline font-semibold">{etykietaKlasy[p.klasa]}</dd></div>}
            </dl>
            <OdCenySklepow p={zOfert} slug={p.slug} className="mt-3 text-base" />
          </header>

          {p.zdjecie ? (
            // Zdjęcie wolno pokazać wyłącznie przy licencji „zielony” (zatwierdzona grafika w panelu producentów).
            <figure className="karta overflow-hidden bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- adres z zewnętrznego źródła producenta, bez optymalizacji */}
              <img src={p.zdjecie.url} alt={`${p.producent} ${p.model}`} className="h-64 w-full object-contain" loading="lazy" />
              {p.zdjecie.wlasciciel && <figcaption className="px-4 py-2 text-xs text-pomocniczy">Zdjęcie: {p.zdjecie.wlasciciel}</figcaption>}
            </figure>
          ) : (
            <div className="karta flex h-40 flex-col items-center justify-center gap-2 bg-biel text-center text-pomocniczy md:h-48">
              <Ikona nazwa="zdjecie" className="h-12 w-12" />
              <p className="text-sm font-semibold">zdjęcie po uzyskaniu zgody producenta</p>
            </div>
          )}

          <SekcjaGdzieKupic oferty={oferty} nazwa={`${p.producent} ${p.model}`} nieaktualna={param(sp, "oferta") === "nieaktualna"} />

          {/* Montaż = osobna usługa (zapytanie do instalatora), wizualnie oddzielona od zakupu w sklepie. */}
          <section aria-labelledby="h-montaz" className="rounded-2xl border-2 border-dashed border-granat/25 bg-biel p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-md">
                <h2 id="h-montaz" className="text-lg">Wolisz z montażem?</h2>
                <p className="mt-1 text-sm text-pomocniczy">Instalator z Twojej okolicy sprawdzi dom, dobierze osprzęt i przygotuje wycenę urządzenia razem z montażem. Bez zobowiązań.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/zapytanie?produkt=${p.slug}${doKodu}`} className="przycisk-drugi">Zamów montaż z wyceną</Link>
                {k?.poziom !== "B" && <Link href={`/kalkulator?produkt=${p.slug}${doKodu}`} className="link self-center text-sm">albo policz sam</Link>}
              </div>
            </div>
          </section>

          {p.opis ? <p className="text-lg">{p.opis}</p> : <p className="text-pomocniczy">Opis: {BRAK_DANYCH}.</p>}

          {bezParametrow && <Uwaga rodzaj="ostrzezenie">Dla tego urządzenia mamy na razie tylko nazwę. Parametry, cena i wymagania są do weryfikacji, a wycena po kontakcie.</Uwaga>}

          <section aria-labelledby="h-param">
            <h2 id="h-param" className="mb-3 text-xl">Parametry</h2>
            <dl className="karta divide-y divide-ramka">
              {parametry.map(([e, w]) => (
                <div key={e} className="grid grid-cols-2 gap-3 p-3 text-sm sm:grid-cols-[1fr_1fr]">
                  <dt className="text-pomocniczy">{e}</dt>
                  <dd className={`font-semibold ${w === BRAK_DANYCH || w === DO_WERYFIKACJI ? "text-pomocniczy" : ""}`}>{w}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="h-komin">
            <h2 id="h-komin" className="mb-3 text-xl">Wymagania kominowe i montażowe producenta</h2>
            <div className="karta relative overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                <thead><tr className="border-b border-ramka text-pomocniczy"><th scope="col" className="p-3">Wymaganie</th><th scope="col" className="p-3">Wartość</th><th scope="col" className="p-3">Poziom</th></tr></thead>
                <tbody>
                  {p.wymogiKominowe.map((w) => (
                    <tr key={w.klucz} className="border-b border-ramka last:border-0">
                      <th scope="row" className="p-3 font-semibold">{w.etykieta}</th>
                      <td className="p-3">{w.poziom === "nie_dotyczy" ? "nie dotyczy" : w.wartosc ?? <span className="text-pomocniczy">{BRAK_DANYCH}</span>}</td>
                      <td className="p-3"><Odznaka rodzaj={w.poziom === "musi" ? "zum" : w.poziom === "do_weryfikacji" ? "weryfikacja" : "neutralna"}>{etykietaPoziomu[w.poziom]}</Odznaka></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-pomocniczy">Wymagania „wymagane” trafiają do zestawu automatycznie, „zalecane” pokazujemy osobno. Źródło: dokumenty producenta (po weryfikacji).</p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2" aria-label="Zalety i wady">
            <div className="karta p-5">
              <h2 className="text-lg">Zalety</h2>
              {p.zalety.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.zalety.map((z) => <li key={z}>{z}</li>)}</ul> : <p className="mt-2 text-sm text-pomocniczy">{BRAK_DANYCH}</p>}
            </div>
            <div className="karta p-5">
              <h2 className="text-lg">Wady</h2>
              {p.wady.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.wady.map((z) => <li key={z}>{z}</li>)}</ul> : <p className="mt-2 text-sm text-pomocniczy">{BRAK_DANYCH}</p>}
            </div>
          </section>

          <section className="karta p-5" aria-labelledby="h-ocena">
            <h2 id="h-ocena" className="text-lg">Ocena</h2>
            <p className="mt-1 font-naglowek text-3xl font-extrabold">{p.ocena != null ? `${p.ocena.toLocaleString("pl-PL")} / 5` : BRAK_DANYCH} {p.ocena != null && p.demo && <Demo />}</p>
            <p className="mt-2 text-sm text-pomocniczy">Kryteria oceny: sprawność, gwarancja, serwis w Polsce i cena. Ranking nie zależy od reklam ani płatnych wyróżnień.</p>
            <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              <li>Sprawność: {p.atrybuty.sprawnosc != null ? `${p.atrybuty.sprawnosc}%` : p.atrybuty.scop55 != null ? `SCOP 55°C: ${p.atrybuty.scop55}` : BRAK_DANYCH}</li>
              <li>Gwarancja: {p.gwarancjaLata != null ? lata(p.gwarancjaLata) : BRAK_DANYCH}</li>
              <li>Serwis w Polsce: {DO_WERYFIKACJI}</li>
              <li>Cena: {kwota(p.cenaBrutto)}</li>
            </ul>
          </section>

          <section aria-labelledby="h-dok">
            <h2 id="h-dok" className="mb-3 text-xl">Dokumenty producenta</h2>
            {p.dokumenty.length ? (
              <ul className="karta divide-y divide-ramka">
                {p.dokumenty.map((d) => (
                  <li key={d.nazwa} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <span className="flex items-center gap-2"><Ikona nazwa="dokument" className="h-4 w-4 text-pomocniczy" /><span className="font-semibold">{d.rodzaj}</span> {d.nazwa}</span>
                    {d.url ? <a href={d.url} className="link" rel="noopener noreferrer" target="_blank">Otwórz</a> : <span className="text-pomocniczy">link po weryfikacji</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="karta p-4 text-sm text-pomocniczy">Dokumenty: {BRAK_DANYCH}. Dodamy je po weryfikacji przez nadzór techniczny.</p>}
          </section>

          <section className="karta p-5" aria-labelledby="h-status">
            <h2 id="h-status" className="text-lg">Status weryfikacji</h2>
            <p className="mt-2 text-sm">{p.status === "zweryfikowane" ? "Dane zweryfikowane przez nadzór techniczny." : "Dane czekają na weryfikację przez nadzór techniczny. Do tego czasu traktuj je jako orientacyjne."}</p>
            {p.zrodloCeny && <p className="mt-1 text-xs text-pomocniczy">Źródło ceny: {p.zrodloCeny}{p.demo ? " (dane pokazowe)" : ""}</p>}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="karta p-6">
            {zOfert && (
              <div className="mb-4 border-b border-ramka pb-4">
                <p className="text-sm text-pomocniczy">W sklepach</p>
                <p className="font-naglowek text-3xl font-extrabold">od {kwota(zOfert.od)} {zOfert.demo && <Demo />}</p>
                <a href="#gdzie-kupic" className="link text-sm">porównaj ceny {zOfert.liczba > 1 ? `w ${zOfert.liczba} sklepach` : "w sklepie"}</a>
              </div>
            )}
            <p className="text-sm text-pomocniczy">Cena orientacyjna urządzenia</p>
            <p className="font-naglowek text-3xl font-extrabold">{p.cenaBrutto != null ? <>od {kwota(p.cenaBrutto)}*</> : kwota(null)} {p.cenaBrutto != null && p.demo && <Demo />}</p>
            <p className="mt-1 text-xs text-pomocniczy">* Cena brutto urządzenia{p.demo ? " (pokazowa)" : ""}, bez montażu i osprzętu.</p>
            <div className="mt-4 border-t border-ramka pt-4 text-sm">
              {lok ? (
                <p>Z montażem od <strong>{montaz != null ? `${kwota(montaz)}*` : ""}</strong>{montaz == null && <strong>montaż – wycena po kontakcie</strong>}<span className="block text-xs text-pomocniczy">dla regionu: {lok.gmina}, pow. {lok.powiat}</span></p>
              ) : (
                <form method="get" className="space-y-2">
                  <label htmlFor="kod" className="etykieta">Kod pocztowy – cena z montażem</label>
                  <div className="flex gap-2">
                    <input id="kod" name="kod" className="pole" inputMode="numeric" pattern="\d{2}-\d{3}" placeholder="np. 32-020" defaultValue={kod} />
                    <button className="przycisk-drugi" type="submit">Pokaż</button>
                  </div>
                  {kod && <p className="text-xs text-red-700">Nieprawidłowy kod pocztowy (format 00-000).</p>}
                  <p className="text-xs text-pomocniczy">Bez kodu: montaż – wycena po kontakcie.</p>
                </form>
              )}
            </div>
          </div>

          <div className="karta space-y-3 p-6">
            <p className="font-semibold">Wolisz z montażem?</p>
            <Link href={`/zapytanie?produkt=${p.slug}${doKodu}`} className="przycisk w-full">Zamów montaż z wyceną</Link>
            {k?.poziom === "B" ? (
              <Link href={`/zapytanie?kat=${p.kategoria}`} className="przycisk-drugi w-full">Ankieta i wycena po kontakcie</Link>
            ) : (
              <Link href={`/kalkulator?produkt=${p.slug}${doKodu}`} className="przycisk-drugi w-full">Policz dokładnie</Link>
            )}
            <p className="text-xs text-pomocniczy">Instalator zadzwoni i sprawdzi konfigurację, a w kalkulatorze policzysz zestaw z montażem samodzielnie.</p>
          </div>
          {k && <Link href={`/porownaj/${k.slug}`} className="link block text-sm">Porównaj z innymi: {k.nazwa}</Link>}
        </aside>
      </div>
      <PasekOfert p={zOfert} />
    </Kontener>
  );
}
