import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SlotReklamowy } from "@/components/reklamy/SlotReklamowy";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { zMontazemOd } from "@/lib/zestawy";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { dozwoloneWRegionie, type StatusPrzepisow } from "@/lib/antysmog/reguly";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import type { Produkt } from "@/lib/typy";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Porownywarka } from "@/components/porownaj/Porownywarka";
import { liczbaZParametru, miaraSprawnosci, param, wymagaBufora, wymagaWkladu, type SP } from "@/components/porownaj/pomocnicze";
import { etykietaKlasy } from "@/lib/zestawy";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";
import { podsumowaniaOfert } from "@/lib/gdzieKupic/serwer";

export async function generateMetadata({ params }: { params: Promise<{ kategoria: string }> }): Promise<Metadata> {
  const { kategoria } = await params;
  const k = (await pobierzKatalog()).kategoria(kategoria);
  return k ? { title: `Porównywarka: ${k.nazwa}`, description: `Porównaj ${k.nazwa.toLowerCase()}: moc, cena, koszt z montażem i gwarancja. Dane oznaczone jako do weryfikacji, ranking bez wpływu reklam.` } : { title: "Nie znaleziono kategorii" };
}

const sortowania = [
  { klucz: "dopasowanie", etykieta: "Dopasowanie do domu" },
  { klucz: "cena", etykieta: "Cena (od najniższej)" },
  { klucz: "sprawnosc", etykieta: "Sprawność / SCOP" },
  { klucz: "gwarancja", etykieta: "Gwarancja" },
  { klucz: "ocena", etykieta: "Ocena" },
];

/** Porównanie z wartościami brakującymi zawsze na końcu. */
function porownajLiczby(a: number | null, b: number | null, malejaco: boolean): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return malejaco ? b - a : a - b;
}

export default async function Porownywarka_({ params, searchParams }: { params: Promise<{ kategoria: string }>; searchParams: Promise<SP> }) {
  const { kategoria } = await params;
  const katalog = await pobierzKatalog();
  const k = katalog.kategoria(kategoria);
  if (!k) notFound();
  const sp = await searchParams;

  const moc = liczbaZParametru(sp, "moc");
  const mocMin = liczbaZParametru(sp, "mocMin");
  const mocMax = liczbaZParametru(sp, "mocMax");
  const klasa = param(sp, "klasa");
  const producent = param(sp, "producent");
  const tylkoZum = param(sp, "zum") === "tak";
  const bez3f = param(sp, "bez3f") === "1";
  const bezBufora = param(sp, "bezBufora") === "1";
  const bezWkladu = param(sp, "bezWkladu") === "1";
  const sort = sortowania.some((s) => s.klucz === param(sp, "sort")) ? param(sp, "sort") : "dopasowanie";
  const kod = param(sp, "kod");
  const lok = await lokalizacja(kod);

  const wszystkie = katalog.produktyKategorii(k.slug);
  const producenci = [...new Set(wszystkie.map((p) => p.producent))].sort((a, b) => a.localeCompare(b, "pl"));

  // Filtry. Urządzenia bez znanej wartości (np. dane startowe) zostają na liście i są oznaczone „do weryfikacji”.
  const lista: Produkt[] = wszystkie.filter((p) => {
    if (mocMin != null && p.mocKw != null && p.mocKw < mocMin) return false;
    if (mocMax != null && p.mocKw != null && p.mocKw > mocMax) return false;
    if (klasa && p.klasa !== klasa) return false;
    if (producent && p.producent !== producent) return false;
    if (tylkoZum && p.listaZum !== "tak") return false;
    if (bez3f && p.wymaga3Faz === "tak") return false;
    if (bezBufora && wymagaBufora(p)) return false;
    if (bezWkladu && wymagaWkladu(p)) return false;
    return true;
  });

  lista.sort((a, b) => {
    if (sort === "cena") return porownajLiczby(a.cenaBrutto, b.cenaBrutto, false);
    if (sort === "sprawnosc") return porownajLiczby(miaraSprawnosci(a), miaraSprawnosci(b), true);
    if (sort === "gwarancja") return porownajLiczby(a.gwarancjaLata, b.gwarancjaLata, true);
    if (sort === "ocena") return porownajLiczby(a.ocena, b.ocena, true);
    // Dopasowanie: najbliższa moc nie mniejsza niż zapotrzebowanie; potem mniejsze moce; bez mocy na końcu.
    if (moc != null) {
      const roznica = (p: Produkt) => (p.mocKw == null ? null : p.mocKw >= moc ? p.mocKw - moc : 1000 + (moc - p.mocKw));
      return porownajLiczby(roznica(a), roznica(b), false);
    }
    return porownajLiczby(a.mocKw, b.mocKw, false) || a.model.localeCompare(b.model, "pl");
  });

  // Przepisy antysmogowe: urządzenia niedozwolone w regionie klienta nie są polecane – na koniec listy, z ostrzeżeniem.
  const przepisy: Record<string, { status: StatusPrzepisow; powod: string }> = {};
  if (lok) {
    const teraz = new Date();
    const reguly = await regulyAntysmogowe(lok.wojewodztwo);
    for (const p of lista) {
      const w = dozwoloneWRegionie({ kategoria: p.kategoria, ekoprojekt: p.ekoprojekt }, reguly, lok.wojewodztwo, lok.gmina, teraz);
      przepisy[p.slug] = { status: w.status, powod: w.powod };
    }
    lista.sort((a, b) => Number(przepisy[a.slug]?.status === "niedozwolone") - Number(przepisy[b.slug]?.status === "niedozwolone"));
  }

  const zMontazem: Record<string, number | null> = {};
  if (lok) {
    const [stawki, schematy] = await Promise.all([stawkiDoWyceny(lok.wojewodztwo), schematyDoDoboru()]);
    for (const p of lista) zMontazem[p.slug] = zMontazemOd(p, lok.wojewodztwo, lok.powiat, stawki, schematy, katalog);
  }

  const oferty = await podsumowaniaOfert(lista.map((p) => p.slug));
  const poczatkowe = param(sp, "porownaj").split(",").filter((s) => lista.some((p) => p.slug === s)).slice(0, 4);
  const klasy = ["budzet", "srednia", "premium"] as const;

  return (
    <>
      <NaglowekStrony
        nadtytul="Porównywarka urządzeń"
        tytul={k.nazwa}
        opis={<>{k.opisKrotki}. Porównujemy tylko urządzenia tej samej kategorii. <Link href="/porownaj" className="link">Wszystkie kategorie</Link> · <Link href="/porownaj/zrodla-ciepla" className="link">porównaj technologie</Link></>}
      />
      <Kontener className="space-y-8 pb-24">
        <form method="get" className="karta grid gap-4 p-5 print:hidden sm:grid-cols-2 lg:grid-cols-4" aria-label="Filtry i sortowanie">
          <input type="hidden" name="porownaj" value={poczatkowe.join(",")} />
          <div>
            <label htmlFor="moc" className="etykieta">Moc z doboru (kW)</label>
            <input id="moc" name="moc" inputMode="decimal" className="pole" defaultValue={moc ?? ""} placeholder="np. 12,6" />
          </div>
          <div>
            <label htmlFor="mocMin" className="etykieta">Moc od (kW)</label>
            <input id="mocMin" name="mocMin" inputMode="decimal" className="pole" defaultValue={mocMin ?? ""} />
          </div>
          <div>
            <label htmlFor="mocMax" className="etykieta">Moc do (kW)</label>
            <input id="mocMax" name="mocMax" inputMode="decimal" className="pole" defaultValue={mocMax ?? ""} />
          </div>
          <div>
            <label htmlFor="kod" className="etykieta">Kod pocztowy (cena z montażem)</label>
            <input id="kod" name="kod" className="pole" inputMode="numeric" pattern="\d{2}-\d{3}" placeholder="np. 32-020" defaultValue={kod} autoComplete="postal-code" />
          </div>
          <div>
            <label htmlFor="klasa" className="etykieta">Klasa</label>
            <select id="klasa" name="klasa" className="pole" defaultValue={klasa}>
              <option value="">dowolna</option>
              {klasy.map((c) => <option key={c} value={c}>{etykietaKlasy[c]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="producent" className="etykieta">Producent</label>
            <select id="producent" name="producent" className="pole" defaultValue={producent}>
              <option value="">wszyscy</option>
              {producenci.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sort" className="etykieta">Sortowanie</label>
            <select id="sort" name="sort" className="pole" defaultValue={sort}>
              {sortowania.map((s) => <option key={s.klucz} value={s.klucz}>{s.etykieta}</option>)}
            </select>
          </div>
          <fieldset className="sm:col-span-2 lg:col-span-4">
            <legend className="etykieta">Filtry dodatkowe</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {[
                { n: "zum", w: "tak", t: "tylko z listy ZUM", c: tylkoZum },
                { n: "bez3f", w: "1", t: "bez wymogu 3 faz", c: bez3f },
                { n: "bezBufora", w: "1", t: "bez wymogu bufora", c: bezBufora },
                { n: "bezWkladu", w: "1", t: "bez wymogu wkładu kominowego", c: bezWkladu },
              ].map((f) => (
                <label key={f.n} className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input type="checkbox" name={f.n} value={f.w} defaultChecked={f.c} className="h-5 w-5 accent-zar" />{f.t}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
            <button type="submit" className="przycisk">Zastosuj</button>
            <Link href={`/porownaj/${k.slug}`} className="link text-sm">Wyczyść filtry</Link>
            {moc != null && <span className="text-sm text-pomocniczy">Dopasowanie do mocy {moc.toLocaleString("pl-PL")} kW (najbliższa moc nie mniejsza niż zapotrzebowanie).</span>}
            {kod && !lok && <span className="text-sm text-red-700">Nieprawidłowy kod pocztowy (format 00-000).</span>}
            {!kod && <span className="text-sm text-pomocniczy">Podaj kod pocztowy, aby zobaczyć „z montażem od”.</span>}
          </div>
        </form>
        {/* Slot reklamowy (15g): poza listą i rankingiem urządzeń, oznaczony „Reklama”. Bez kampanii niewidoczny. */}
        <SlotReklamowy slot="kategoria-baner" kontekst={{ kategoria: k.slug, wojewodztwo: lok?.wojewodztwo ?? null }} className="print:hidden" />

        <Porownywarka
          key={poczatkowe.join(",")}
          kategoria={k.slug}
          przepisy={przepisy}
          oferty={oferty}
          nazwaKategorii={k.nazwa}
          poziom={k.poziom}
          produkty={lista}
          zMontazem={zMontazem}
          maLokalizacje={!!lok}
          atrybuty={katalog.atrybutyKategorii[k.slug] ?? []}
          poczatkowe={poczatkowe}
          kod={lok ? kod : ""}
          mocZDoboru={moc}
        />
      </Kontener>
    </>
  );
}
