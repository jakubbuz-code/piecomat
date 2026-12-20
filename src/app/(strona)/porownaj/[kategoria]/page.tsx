import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SlotReklamowy } from "@/components/reklamy/SlotReklamowy";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { zMontazemOd, etykietaKlasy } from "@/lib/zestawy";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { dozwoloneWRegionie, type StatusPrzepisow } from "@/lib/antysmog/reguly";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Porownywarka } from "@/components/porownaj/Porownywarka";
import { PanelFiltrow } from "@/components/porownaj/PanelFiltrow";
import { PasekPorownania, UstawSchowek } from "@/components/porownaj/Schowek";
import { liczbaZParametru, param, type SP } from "@/components/porownaj/pomocnicze";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";
import { podsumowaniaOfert } from "@/lib/gdzieKupic/serwer";
import { SORTOWANIA, dostepneFiltry, filtruj, slugiZParametru, sortowanieZParametru, sortuj, type FiltryListy } from "@/lib/porownanie/modele";

export async function generateMetadata({ params }: { params: Promise<{ kategoria: string }> }): Promise<Metadata> {
  const { kategoria } = await params;
  const k = (await pobierzKatalog()).kategoria(kategoria);
  return k ? { title: `Porównywarka: ${k.nazwa}`, description: `Porównaj ${k.nazwa.toLowerCase()}: moc, efektywność, hałas, ceny w sklepach i koszt z montażem. Kolejność bez wpływu reklam i prowizji.`, alternates: { canonical: `/porownaj/${k.slug}` } } : { title: "Nie znaleziono kategorii" };
}

export default async function Porownywarka_({ params, searchParams }: { params: Promise<{ kategoria: string }>; searchParams: Promise<SP> }) {
  const { kategoria } = await params;
  const katalog = await pobierzKatalog();
  const k = katalog.kategoria(kategoria);
  if (!k) notFound();
  const sp = await searchParams;

  const moc = liczbaZParametru(sp, "moc");
  const f: FiltryListy = {
    mocMin: liczbaZParametru(sp, "mocMin"),
    mocMax: liczbaZParametru(sp, "mocMax"),
    cenaMax: liczbaZParametru(sp, "cenaMax"),
    klasa: param(sp, "klasa"),
    producent: param(sp, "producent"),
    zum: param(sp, "zum") === "tak",
    czynnik: param(sp, "czynnik"),
    efektywnoscMin: liczbaZParametru(sp, "efMin"),
    glosnoscMax: liczbaZParametru(sp, "glMax"),
    bez3f: param(sp, "bez3f") === "1",
    bezBufora: param(sp, "bezBufora") === "1",
    bezWkladu: param(sp, "bezWkladu") === "1",
  };
  const sort = sortowanieZParametru(param(sp, "sort"));
  const kod = param(sp, "kod");
  const lok = await lokalizacja(kod);

  const wszystkie = katalog.produktyKategorii(k.slug);
  const dostepne = dostepneFiltry(wszystkie);
  const ofertyWszystkich = await podsumowaniaOfert(wszystkie.map((p) => p.slug));
  const { lista: przefiltrowane, bezDanych } = filtruj(wszystkie, f);
  let lista = sortuj(przefiltrowane, sort, { moc, oferty: ofertyWszystkich });

  // Przepisy antysmogowe: urządzenia niedozwolone w regionie klienta nie są polecane – na koniec listy, z ostrzeżeniem.
  const przepisy: Record<string, { status: StatusPrzepisow; powod: string }> = {};
  const zMontazem: Record<string, number | null> = {};
  if (lok) {
    const teraz = new Date();
    const [reguly, stawki, schematy] = await Promise.all([regulyAntysmogowe(lok.wojewodztwo), stawkiDoWyceny(lok.wojewodztwo), schematyDoDoboru()]);
    for (const p of lista) {
      const w = dozwoloneWRegionie({ kategoria: p.kategoria, ekoprojekt: p.ekoprojekt }, reguly, lok.wojewodztwo, lok.gmina, teraz);
      przepisy[p.slug] = { status: w.status, powod: w.powod };
      zMontazem[p.slug] = zMontazemOd(p, lok.wojewodztwo, lok.powiat, stawki, schematy, katalog);
    }
    lista = [...lista].sort((a, b) => Number(przepisy[a.slug]?.status === "niedozwolone") - Number(przepisy[b.slug]?.status === "niedozwolone"));
  }

  const oferty = Object.fromEntries(lista.map((p) => [p.slug, ofertyWszystkich[p.slug] ?? null]));
  const zAdresu = slugiZParametru(param(sp, "porownaj")).map((s) => wszystkie.find((p) => p.slug === s)).filter((p) => !!p);
  const aktywne = [f.mocMin, f.mocMax, f.cenaMax, f.efektywnoscMin, f.glosnoscMax, moc].filter((x) => x != null).length
    + [f.klasa, f.producent, f.czynnik, kod].filter(Boolean).length + [f.zum, f.bez3f, f.bezBufora, f.bezWkladu].filter(Boolean).length;
  const etykietaSortu = SORTOWANIA.find((s) => s.klucz === sort)!.etykieta;
  const checkboxy = [
    dostepne.zum && { n: "zum", w: "tak", t: "tylko z listy ZUM", c: f.zum },
    dostepne.trzyFazy && { n: "bez3f", w: "1", t: "bez wymogu 3 faz", c: f.bez3f },
    dostepne.bufor && { n: "bezBufora", w: "1", t: "bez wymogu bufora", c: f.bezBufora },
    dostepne.wklad && { n: "bezWkladu", w: "1", t: "bez wymogu wkładu kominowego", c: f.bezWkladu },
  ].filter((x): x is { n: string; w: string; t: string; c: boolean } => !!x);

  return (
    <>
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "Porównywarka", url: "/porownaj" }, { nazwa: k.nazwa }])} />
      {zAdresu.length > 0 && <UstawSchowek pozycje={zAdresu.map((p) => ({ slug: p.slug, nazwa: `${p.producent} ${p.model}`, kategoria: p.kategoria }))} />}
      <NaglowekStrony
        nadtytul="Porównywarka urządzeń"
        tytul={k.nazwa}
        opis={<>{k.opisKrotki}. Dodaj do 4 modeli do porównania i zobacz je obok siebie. <Link href="/porownaj" className="link">Wszystkie kategorie</Link> · <Link href="/porownaj/zrodla-ciepla" className="link">porównaj technologie</Link></>}
      />
      <Kontener className="pb-28">
        <div className="grid gap-6 lg:grid-cols-[280px_1fr] [&>*]:min-w-0">
          <aside className="lg:sticky lg:top-24 lg:self-start print:hidden">
            <PanelFiltrow aktywne={aktywne}>
              <form method="get" className="karta grid gap-4 p-4" aria-label="Filtry i sortowanie">
                <div>
                  <label htmlFor="sort" className="etykieta">Sortuj</label>
                  <select id="sort" name="sort" className="pole" defaultValue={sort}>
                    {SORTOWANIA.map((s) => <option key={s.klucz} value={s.klucz}>{s.etykieta}</option>)}
                  </select>
                </div>
                {dostepne.moc && (
                  <>
                    <div>
                      <label htmlFor="moc" className="etykieta">Moc z doboru (kW)</label>
                      <input id="moc" name="moc" inputMode="decimal" className="pole" defaultValue={moc ?? ""} placeholder="np. 9,5" />
                    </div>
                    <fieldset className="grid grid-cols-2 gap-2">
                      <legend className="etykieta">Moc znamionowa (kW)</legend>
                      <input aria-label="Moc od (kW)" name="mocMin" inputMode="decimal" className="pole" defaultValue={f.mocMin ?? ""} placeholder="od" />
                      <input aria-label="Moc do (kW)" name="mocMax" inputMode="decimal" className="pole" defaultValue={f.mocMax ?? ""} placeholder="do" />
                    </fieldset>
                  </>
                )}
                {dostepne.cena && (
                  <div>
                    <label htmlFor="cenaMax" className="etykieta">Cena urządzenia do (zł)</label>
                    <input id="cenaMax" name="cenaMax" inputMode="numeric" className="pole" defaultValue={f.cenaMax ?? ""} placeholder="np. 30000" />
                  </div>
                )}
                {dostepne.efektywnosc && (
                  <div>
                    <label htmlFor="efMin" className="etykieta">{dostepne.efektywnosc.etykieta}{dostepne.efektywnosc.jednostka && ` (${dostepne.efektywnosc.jednostka})`}</label>
                    <input id="efMin" name="efMin" inputMode="decimal" className="pole" defaultValue={f.efektywnoscMin ?? ""} placeholder={dostepne.efektywnosc.jednostka ? "np. 90" : "np. 3,5"} />
                  </div>
                )}
                {dostepne.glosnosc && (
                  <div>
                    <label htmlFor="glMax" className="etykieta">Głośność do (dB(A))</label>
                    <input id="glMax" name="glMax" inputMode="numeric" className="pole" defaultValue={f.glosnoscMax ?? ""} placeholder="np. 50" />
                  </div>
                )}
                {dostepne.czynniki.length > 0 && (
                  <div>
                    <label htmlFor="czynnik" className="etykieta">Czynnik chłodniczy</label>
                    <select id="czynnik" name="czynnik" className="pole" defaultValue={f.czynnik}>
                      <option value="">dowolny</option>
                      {dostepne.czynniki.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                )}
                {dostepne.klasy.length > 0 && (
                  <div>
                    <label htmlFor="klasa" className="etykieta">Klasa cenowa</label>
                    <select id="klasa" name="klasa" className="pole" defaultValue={f.klasa}>
                      <option value="">dowolna</option>
                      {dostepne.klasy.map((c) => <option key={c} value={c}>{etykietaKlasy[c as keyof typeof etykietaKlasy]}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label htmlFor="producent" className="etykieta">Producent</label>
                  <select id="producent" name="producent" className="pole" defaultValue={f.producent}>
                    <option value="">wszyscy</option>
                    {dostepne.producenci.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                {checkboxy.length > 0 && (
                  <fieldset>
                    <legend className="etykieta">Wymagania</legend>
                    {checkboxy.map((c) => (
                      <label key={c.n} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" name={c.n} value={c.w} defaultChecked={c.c} className="h-5 w-5 accent-zar" />{c.t}
                      </label>
                    ))}
                  </fieldset>
                )}
                <div>
                  <label htmlFor="kod" className="etykieta">Kod pocztowy (cena z montażem)</label>
                  <input id="kod" name="kod" className="pole" inputMode="numeric" pattern="\d{2}-\d{3}" placeholder="np. 32-020" defaultValue={kod} autoComplete="postal-code" />
                  {kod && !lok && <p className="mt-1 text-xs text-red-700">Nieprawidłowy kod pocztowy (format 00-000).</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" className="przycisk flex-1">Pokaż wyniki</button>
                  <Link href={`/porownaj/${k.slug}`} className="link text-sm">Wyczyść</Link>
                </div>
                <p className="text-xs text-pomocniczy">Filtrujemy tylko po parametrach, które mamy w danych tej kategorii.</p>
              </form>
            </PanelFiltrow>
          </aside>

          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm"><strong>{lista.length}</strong> {lista.length === 1 ? "model" : lista.length >= 2 && lista.length <= 4 ? "modele" : "modeli"} · kolejność: {etykietaSortu.toLowerCase()}</p>
              <Link href="/jak-zarabiamy#kolejnosc" className="text-xs text-pomocniczy underline-offset-2 hover:underline">Kolejność nie zależy od reklam ani prowizji</Link>
            </div>
            {moc != null && <p className="text-sm text-pomocniczy">Dopasowanie do mocy {moc.toLocaleString("pl-PL")} kW: najpierw najbliższa moc nie mniejsza niż zapotrzebowanie.</p>}
            {bezDanych > 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Ukryliśmy {bezDanych} {bezDanych === 1 ? "model" : "modeli"} bez danych potrzebnych do filtra (parametr „do weryfikacji”). <Link href={`/porownaj/${k.slug}`} className="link">Pokaż wszystkie</Link></p>}

            {/* Slot reklamowy (15g): poza listą i rankingiem urządzeń, oznaczony „Reklama”. Bez kampanii niewidoczny. */}
            <SlotReklamowy slot="kategoria-baner" kontekst={{ kategoria: k.slug, wojewodztwo: lok?.wojewodztwo ?? null }} className="print:hidden" />

            <Porownywarka
              kategoria={k.slug}
              przepisy={przepisy}
              oferty={oferty}
              nazwaKategorii={k.nazwa}
              poziom={k.poziom}
              produkty={lista}
              zMontazem={zMontazem}
              maLokalizacje={!!lok}
              atrybuty={katalog.atrybutyKategorii[k.slug] ?? []}
              kod={lok ? kod : ""}
              mocZDoboru={moc}
            />
          </div>
        </div>
      </Kontener>
      <PasekPorownania />
    </>
  );
}
