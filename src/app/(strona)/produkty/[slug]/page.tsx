import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { etykietaKlasy, zMontazemOd } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { DO_WERYFIKACJI, kw, kwota, lata, data as dataPL } from "@/lib/format";
import { Kontener, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji, ListaZum, Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";
import { param, type SP } from "@/components/porownaj/pomocnicze";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { historiaCeny, ofertyDoKarty } from "@/lib/gdzieKupic/serwer";
import { podsumuj, wSklepach } from "@/lib/gdzieKupic/oferty";
import { PasekOfert, SekcjaGdzieKupic } from "@/components/gdzieKupic/GdzieKupic";
import { HistoriaCeny } from "@/components/gdzieKupic/HistoriaCeny";
import { adresPorownania, glosnosc, miaraEfektywnosci, podobneModele, zbudujPorownanie } from "@/lib/porownanie/modele";
import { produktJsonLd } from "@/lib/porownanie/jsonLd";
import { PasekPorownania, PrzyciskPorownania } from "@/components/porownaj/Schowek";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = (await pobierzKatalog()).produkt(slug);
  if (!p) return { title: "Nie znaleziono produktu" };
  return {
    title: `${p.producent} ${p.model} – parametry, ceny w sklepach`,
    description: `${p.producent} ${p.model}: parametry z karty producenta, aktualne ceny w sklepach, historia ceny i montaż z instalatorem. Brak danych oznaczamy „do weryfikacji”.`,
    alternates: { canonical: `/produkty/${p.slug}` },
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
  const [oferty, historia] = await Promise.all([ofertyDoKarty(p.slug), historiaCeny(p.slug)]);
  const zOfert = podsumuj(oferty);
  const grupy = zbudujPorownanie({ produkty: [p], atrybuty }).filter((g) => g.klucz !== "ceny");
  const podobne = podobneModele(p, katalog.produkty, 3);
  const ef = miaraEfektywnosci(p);
  const gl = glosnosc(p);
  const nazwa = `${p.producent} ${p.model}`;
  const ld = produktJsonLd(p, oferty, k?.nazwa);
  const linkZapytania = `/zapytanie?produkt=${p.slug}${doKodu}`;

  const kluczowe: [string, string, boolean][] = [
    ["Moc", p.mocKw != null ? kw(p.mocKw) : DO_WERYFIKACJI, p.mocKw == null],
    ...(atrybuty.some((a) => a.klucz === "scop55" || a.klucz === "sprawnosc") ? [["Efektywność", ef?.etykieta ?? DO_WERYFIKACJI, !ef] as [string, string, boolean]] : []),
    ...(atrybuty.some((a) => a.klucz === "glosnosc") ? [["Głośność", gl != null ? `${gl.toLocaleString("pl-PL")} dB(A)` : DO_WERYFIKACJI, gl == null] as [string, string, boolean]] : []),
    ["Gwarancja", p.gwarancjaLata != null ? lata(p.gwarancjaLata) : DO_WERYFIKACJI, p.gwarancjaLata == null],
  ];

  return (
    <Kontener className="py-8 pb-40 md:py-12 lg:pb-28">
      <JsonLd dane={breadcrumbJsonLd([
        { nazwa: "Strona główna", url: "/" },
        { nazwa: "Porównywarka", url: "/porownaj" },
        ...(k ? [{ nazwa: k.nazwa, url: `/porownaj/${k.slug}` }] : []),
        { nazwa },
      ])} />
      {ld && <JsonLd dane={ld} />}
      <nav aria-label="Ścieżka" className="mb-4 text-sm text-pomocniczy">
        <Link href="/porownaj" className="link">Porównywarka</Link>
        {k && <> / <Link href={`/porownaj/${k.slug}`} className="link">{k.nazwa}</Link></>}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="space-y-10">
          <header className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {p.demo && <Demo />}
              {p.status === "do_weryfikacji" && <DoWeryfikacji />}
              {p.kategoriaDoWeryfikacji && <Odznaka rodzaj="weryfikacja">kategoria do weryfikacji</Odznaka>}
              {p.listaZum === "tak" && <ListaZum />}
              {p.klasa && <Odznaka>{etykietaKlasy[p.klasa]}</Odznaka>}
            </div>
            <div>
              <p className="text-sm font-semibold text-pomocniczy">{p.producent}</p>
              <h1 className="text-3xl md:text-5xl">{p.model}</h1>
              {k && <p className="mt-1 text-pomocniczy">{k.nazwa}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {kluczowe.map(([e, w, brak]) => (
                <div key={e} className="rounded-xl border border-ramka bg-white px-3 py-2">
                  <dt className="text-xs text-pomocniczy">{e}</dt>
                  <dd className={`font-semibold ${brak ? "text-sm font-normal text-pomocniczy italic" : ""}`}>{w}</dd>
                </div>
              ))}
            </dl>
            {/* Miejsce na <PasmoMocy> (komponent grafika): pasmo modulacji mocy względem zapotrzebowania domu. */}
            <div className="flex flex-wrap items-center gap-3">
              <PrzyciskPorownania p={{ slug: p.slug, nazwa, kategoria: p.kategoria }} />
              {podobne[0] && <Link href={adresPorownania([p.slug, podobne[0].slug])} className="link text-sm">Porównaj z {podobne[0].model}</Link>}
            </div>
          </header>

          {p.zdjecie ? (
            // Zdjęcie wolno pokazać wyłącznie przy licencji „zielony” (zatwierdzona grafika w panelu producentów).
            <figure className="karta overflow-hidden bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- adres z zewnętrznego źródła producenta, bez optymalizacji */}
              <img src={p.zdjecie.url} alt={nazwa} className="h-64 w-full object-contain" loading="lazy" />
              {p.zdjecie.wlasciciel && <figcaption className="px-4 py-2 text-xs text-pomocniczy">Zdjęcie: {p.zdjecie.wlasciciel}</figcaption>}
            </figure>
          ) : (
            <div className="flex h-28 items-center justify-center gap-3 rounded-karta border border-dashed border-ramka bg-white/60 text-center text-pomocniczy">
              <Ikona nazwa="zdjecie" className="h-8 w-8" />
              <p className="text-sm font-semibold">zdjęcie po uzyskaniu zgody producenta</p>
            </div>
          )}

          {/* ŹRÓDŁO 1: afiliacja – „Gdzie kupić” (przyciski obrysowe, oznaczenie „link partnerski”). */}
          <SekcjaGdzieKupic oferty={oferty} nazwa={nazwa} slug={p.slug} nieaktualna={param(sp, "oferta") === "nieaktualna"} />

          <section aria-labelledby="h-historia" className="space-y-2">
            <h2 id="h-historia" className="text-lg">Historia ceny w sklepach</h2>
            <HistoriaCeny h={historia} cenaTeraz={zOfert ? { od: zOfert.od, aktualizacja: zOfert.aktualizacja } : null} />
          </section>

          {/* ŹRÓDŁO 2: lead – montaż z instalatorem. Wyraźnie osobny blok, pomarańczowe CTA do /zapytanie z modelem w adresie. */}
          <section id="montaz" aria-labelledby="h-montaz" className="scroll-mt-24 rounded-karta border-2 border-plomien/40 bg-plomien/5 p-5 md:p-6">
            <p className="text-xs font-semibold tracking-wide text-zar uppercase">Montaż z instalatorem</p>
            <h2 id="h-montaz" className="mt-1 text-xl">{nazwa} z montażem</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />Instalator z Twojego powiatu sprawdzi dom i dobierze osprzęt.</li>
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />Zapytanie trafia do jednej firmy – nie do kilku naraz.</li>
              <li className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />Wycena bez zobowiązań, z informacją o dotacji.</li>
            </ul>
            {lok && <p className="mt-3 text-sm">Orientacyjnie z montażem od <strong>{montaz != null ? `${kwota(montaz)}*` : "– wycena po kontakcie"}</strong> <span className="text-pomocniczy">({lok.gmina}, pow. {lok.powiat})</span></p>}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href={linkZapytania} className="przycisk">Zapytaj o montaż tego modelu<Ikona nazwa="strzalka" /></Link>
              {k?.poziom === "B"
                ? <Link href={`/zapytanie?kat=${p.kategoria}`} className="link text-sm">ankieta i wycena po kontakcie</Link>
                : <Link href={`/kalkulator?produkt=${p.slug}${doKodu}`} className="link text-sm">albo policz zestaw sam</Link>}
            </div>
            <p className="mt-3 text-xs text-pomocniczy">Instalator płaci nam za przekazane zapytanie – to nie wpływa na listę modeli ani ceny sklepów. <Link href="/jak-zarabiamy" className="underline underline-offset-2">Jak zarabiamy</Link></p>
          </section>

          {p.opis ? <p className="text-lg">{p.opis}</p> : null}
          {bezParametrow && <Uwaga rodzaj="ostrzezenie">Dla tego urządzenia mamy na razie tylko nazwę. Parametry, cena i wymagania są do weryfikacji, a wycena po kontakcie.</Uwaga>}

          <section aria-labelledby="h-param">
            <h2 id="h-param" className="mb-3 text-xl">Parametry</h2>
            <div className="karta overflow-hidden">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">Parametry {nazwa}</caption>
                {grupy.map((g) => (
                  <tbody key={g.klucz}>
                    <tr className="bg-biel"><th colSpan={2} scope="colgroup" className="px-3 py-2 text-xs font-bold tracking-wide text-pomocniczy uppercase">{g.tytul}</th></tr>
                    {g.wiersze.map((w) => (
                      <tr key={w.klucz} className="border-b border-ramka last:border-0">
                        <th scope="row" className="w-1/2 p-3 font-normal text-pomocniczy">{w.etykieta}</th>
                        <td className={`p-3 font-semibold ${w.komorki[0].brak ? "font-normal text-pomocniczy italic" : ""}`}>{w.komorki[0].tekst}</td>
                      </tr>
                    ))}
                    {g.uwaga && <tr><td colSpan={2} className="px-3 pb-3 text-xs text-pomocniczy">{g.uwaga}</td></tr>}
                  </tbody>
                ))}
              </table>
            </div>
            <p className="mt-2 text-xs text-pomocniczy">Źródło: karta techniczna i DTR producenta (po weryfikacji przez nadzór techniczny). „Do weryfikacji” = brak wartości w dokumentach – niczego nie zgadujemy.</p>
          </section>

          {(p.zalety.length > 0 || p.wady.length > 0) && (
            <section className="grid gap-4 sm:grid-cols-2" aria-label="Zalety i wady">
              <div className="karta p-5">
                <h2 className="text-lg">Zalety</h2>
                {p.zalety.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.zalety.map((z) => <li key={z}>{z}</li>)}</ul> : <p className="mt-2 text-sm text-pomocniczy">{DO_WERYFIKACJI}</p>}
              </div>
              <div className="karta p-5">
                <h2 className="text-lg">Wady</h2>
                {p.wady.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.wady.map((z) => <li key={z}>{z}</li>)}</ul> : <p className="mt-2 text-sm text-pomocniczy">{DO_WERYFIKACJI}</p>}
              </div>
            </section>
          )}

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
            ) : <p className="karta p-4 text-sm text-pomocniczy">Dokumenty: {DO_WERYFIKACJI}. Dodamy je po weryfikacji przez nadzór techniczny.</p>}
            <p className="mt-2 text-xs text-pomocniczy">{p.status === "zweryfikowane" ? "Dane zweryfikowane przez nadzór techniczny." : "Dane czekają na weryfikację przez nadzór techniczny – traktuj je jako orientacyjne."}{p.zrodloCeny && <> Źródło ceny orientacyjnej: {p.zrodloCeny}{p.demo ? " (dane pokazowe)" : ""}.</>}</p>
          </section>

          {podobne.length > 0 && (
            <section aria-labelledby="h-podobne">
              <h2 id="h-podobne" className="mb-3 text-xl">Porównaj z…</h2>
              <ul className="grid gap-3 sm:grid-cols-3">
                {podobne.map((x) => (
                  <li key={x.slug} className="karta flex flex-col gap-2 p-4">
                    <div className="flex flex-wrap gap-1.5">{x.demo && <Demo />}{x.status === "do_weryfikacji" && <DoWeryfikacji />}</div>
                    <p className="text-xs text-pomocniczy">{x.producent}</p>
                    <Link href={`/produkty/${x.slug}`} className="font-naglowek font-extrabold hover:underline">{x.model}</Link>
                    <p className="text-sm text-pomocniczy">{x.mocKw != null ? kw(x.mocKw) : `moc ${DO_WERYFIKACJI}`}{miaraEfektywnosci(x) ? ` · ${miaraEfektywnosci(x)!.etykieta}` : ""}</p>
                    <Link href={adresPorownania([p.slug, x.slug])} className="przycisk-drugi mt-auto min-h-11 text-sm">Porównaj obok siebie</Link>
                  </li>
                ))}
              </ul>
              {k && <Link href={`/porownaj/${k.slug}`} className="link mt-3 inline-block text-sm">Wszystkie: {k.nazwa}</Link>}
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="karta p-5">
            {zOfert ? (
              <>
                <p className="text-sm text-pomocniczy">W sklepach partnerskich</p>
                <p className="font-naglowek text-3xl font-extrabold">od {kwota(zOfert.od)} {zOfert.demo && <Demo />}</p>
                <p className="text-xs text-pomocniczy">ceny z {dataPL(zOfert.aktualizacja)} · {wSklepach(zOfert.liczba)}</p>
                <a href="#gdzie-kupic" className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-przycisk border border-granat/30 bg-white px-4 text-sm font-semibold hover:border-granat">Porównaj ceny sklepów</a>
              </>
            ) : (
              <>
                <p className="text-sm text-pomocniczy">Cena orientacyjna urządzenia</p>
                <p className="font-naglowek text-3xl font-extrabold">{p.cenaBrutto != null ? kwota(p.cenaBrutto) : <span className="text-lg text-pomocniczy">{DO_WERYFIKACJI}</span>} {p.cenaBrutto != null && p.demo && <Demo />}</p>
                <p className="text-xs text-pomocniczy">brutto, bez montażu i osprzętu · brak aktualnych ofert sklepów</p>
              </>
            )}
            {!lok && (
              <form method="get" className="mt-4 space-y-2 border-t border-ramka pt-4">
                <label htmlFor="kod" className="etykieta">Kod pocztowy – cena z montażem</label>
                <div className="flex gap-2">
                  <input id="kod" name="kod" className="pole" inputMode="numeric" pattern="\d{2}-\d{3}" placeholder="np. 32-020" defaultValue={kod} autoComplete="postal-code" />
                  <button className="przycisk-drugi" type="submit">Pokaż</button>
                </div>
                {kod && <p className="text-xs text-red-700">Nieprawidłowy kod pocztowy (format 00-000).</p>}
              </form>
            )}
          </div>
          <div className="rounded-karta border-2 border-plomien/40 bg-plomien/5 p-5">
            <p className="text-xs font-semibold tracking-wide text-zar uppercase">Montaż z instalatorem</p>
            {lok && montaz != null && <p className="mt-1 text-sm">z montażem od <strong>{kwota(montaz)}*</strong></p>}
            <Link href={linkZapytania} className="przycisk mt-3 w-full">Zapytaj o montaż</Link>
            <p className="mt-2 text-xs text-pomocniczy">Jedna firma z Twojego powiatu. Bez zobowiązań.</p>
          </div>
          {lok && montaz != null && <p className="text-xs text-pomocniczy">* Orientacyjny zestaw z montażem wg cennika regionu, bez dotacji.</p>}
        </aside>
      </div>
      <PasekOfert p={zOfert} />
      <PasekPorownania wyzej={!!zOfert} />
    </Kontener>
  );
}
