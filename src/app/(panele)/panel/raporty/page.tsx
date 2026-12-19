import { Demo } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PolePoziom, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { raport } from "@/lib/demo/operacje";
import { CzasReakcjiZBazy } from "@/components/panel/nadzor/CzasReakcjiZBazy";
import { RaportZBazy } from "@/components/panel/nadzor/RaportZBazy";
import { RaportObslugi } from "@/components/panel/nadzor/RaportObslugi";
import { RaportLejka } from "@/components/panel/nadzor/RaportLejka";
import { bazaDostepna } from "@/lib/db";
import { trybDemo } from "@/lib/demo/tryb";
import { zakresDat } from "@/lib/raporty/agregacje";

export const dynamic = "force-dynamic";

export default async function Raporty({ searchParams }: { searchParams: Promise<{ od?: string; do?: string }> }) {
  const p = await searchParams;
  const zakres = zakresDat(p.od, p.do);
  const maxL = raport.lejek[0].liczba;
  const maxW = Math.max(...raport.wojewodztwa.map((w) => w.zapytania));
  const maxT = Math.max(...raport.tygodnie.map((t) => t.zapytania));
  return (
    <>
      <TytulPanelu tytul="Raporty" opis={trybDemo() ? "Sekcje oznaczone „z bazy” pokazują prawdziwe dane, pozostałe liczby są pokazowe." : "Dane z bazy."} akcje={trybDemo() ? <div className="flex items-center gap-3"><Demo /></div> : undefined} />
      <RaportZBazy zakres={zakres} />
      <RaportLejka zakres={zakres} />
      <RaportObslugi zakres={zakres} />
      <CzasReakcjiZBazy />
      {!trybDemo() ? null : <>
      {bazaDostepna() ? <h2 className="mt-10 text-xl">Dane pokazowe (demo)</h2> : <KomunikatDemo>Raporty z bazy pojawią się po podłączeniu bazy danych.</KomunikatDemo>}
      <Sekcja tytul="Lejek konwersji">
        <div className="karta space-y-3 p-5">
          {raport.lejek.map((e, i) => (
            <PolePoziom key={e.etap} etykieta={e.etap} procent={(e.liczba / maxL) * 100} wartosc={`${e.liczba}${i > 0 ? ` (${Math.round((e.liczba / raport.lejek[i - 1].liczba) * 100)}%)` : ""}`} />
          ))}
          <p className="text-xs text-pomocniczy">W nawiasie: przejście z poprzedniego etapu.</p>
        </div>
      </Sekcja>
      <div className="grid gap-6 lg:grid-cols-2">
        <Sekcja tytul="Zapytania per województwo">
          <div className="karta space-y-3 p-5">{raport.wojewodztwa.map((w) => <PolePoziom key={w.nazwa} etykieta={w.nazwa} procent={(w.zapytania / maxW) * 100} wartosc={w.zapytania} />)}</div>
        </Sekcja>
        <Sekcja tytul="Udział kategorii">
          <div className="karta space-y-3 p-5">{raport.kategorie.map((k) => <PolePoziom key={k.nazwa} etykieta={k.nazwa} procent={k.udzial} wartosc={`${k.udzial}%`} />)}</div>
        </Sekcja>
      </div>
      <Sekcja tytul="Trend tygodniowy">
        <div className="karta p-5">
          <div className="flex h-48 items-end gap-2" role="img" aria-label="Zapytania w kolejnych tygodniach">
            {raport.tygodnie.map((t) => (
              <div key={t.tydzien} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-semibold">{t.zapytania}</span>
                <span className="w-full rounded-t bg-granat" style={{ height: `${(t.zapytania / maxT) * 140}px` }} />
                <span className="text-xs text-pomocniczy">tydz. {t.tydzien}</span>
              </div>
            ))}
          </div>
        </div>
      </Sekcja>
      </>}
    </>
  );
}
