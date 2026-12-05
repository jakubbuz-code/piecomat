import { bazaDostepna, db } from "@/lib/db";
import { PolePoziom } from "@/components/panel/nadzor/Wspolne";
import { RODZAJE_ZESTAWIEN, raportZapytan } from "@/lib/raporty/agregacje";

type Pozycja = { nazwa: string; liczba: number };

function Lista({ tytul, l }: { tytul: string; l: Pozycja[] }) {
  const max = Math.max(1, ...l.map((x) => x.liczba));
  return (
    <div className="karta space-y-3 p-5">
      <h3 className="text-base">{tytul}</h3>
      {l.length === 0 ? <p className="text-sm text-pomocniczy">Brak danych.</p> : l.slice(0, 10).map((x) => <PolePoziom key={x.nazwa} etykieta={x.nazwa} procent={(x.liczba / max) * 100} wartosc={x.liczba} />)}
    </div>
  );
}

type Zakres = { odS: string; doS: string; od: Date; doWyl: Date };

/** Raport 15h z prawdziwych zapytań w wybranym okresie, z filtrem dat i eksportem CSV. */
export async function RaportZBazy({ zakres }: { zakres: Zakres }) {
  if (!bazaDostepna()) return null;
  const lista = await db().zapytanie.findMany({ where: { utworzono: { gte: zakres.od, lt: zakres.doWyl } }, select: { wojewodztwo: true, powiat: true, kategoria: true, zrodlo: true, status: true } });
  const r = raportZapytan(lista);
  return (
    <section className="mb-10">
      <h2 className="text-xl">Zapytania z bazy</h2>
      <form className="karta mt-3 flex flex-wrap items-end gap-4 p-5" method="get">
        <div><label className="etykieta" htmlFor="od">Od</label><input id="od" name="od" type="date" className="pole" defaultValue={zakres.odS} /></div>
        <div><label className="etykieta" htmlFor="do">Do</label><input id="do" name="do" type="date" className="pole" defaultValue={zakres.doS} /></div>
        <button className="przycisk-drugi">Pokaż</button>
        <a className="przycisk" href={`/api/panel/raporty/zapytania?od=${zakres.odS}&do=${zakres.doS}`}>Eksport CSV</a>
        <span className="flex flex-wrap gap-2 text-sm">Zestawienia CSV: {RODZAJE_ZESTAWIEN.map((r) => <a key={r} className="link" href={`/api/panel/raporty/zestawienie?rodzaj=${r}&od=${zakres.odS}&do=${zakres.doS}`}>{r}</a>)}</span>
        <p className="w-full text-xs text-pomocniczy">CSV bez danych osobowych klienta. Zapytania czekające na kod SMS nie są liczone{r.niepotwierdzoneSms ? ` (w okresie: ${r.niepotwierdzoneSms})` : ""}.</p>
      </form>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="karta space-y-3 p-5">
          <h3 className="text-base">Lejek ({r.razem} zapytań)</h3>
          {r.lejek.map((e, i) => <PolePoziom key={e.etap} etykieta={e.etap} procent={(e.liczba / Math.max(1, r.razem)) * 100} wartosc={`${e.liczba}${i > 0 && r.lejek[i - 1].liczba ? ` (${Math.round((e.liczba / r.lejek[i - 1].liczba) * 100)}%)` : ""}`} />)}
          <p className="text-xs text-pomocniczy">Pełna ścieżka (od startu doboru) – w sekcji „Konwersja ścieżki” poniżej.</p>
        </div>
        <Lista tytul="Źródła ruchu" l={r.zrodla} />
        <Lista tytul="Województwa" l={r.wojewodztwa} />
        <Lista tytul="Powiaty" l={r.powiaty} />
        <Lista tytul="Kategorie" l={r.kategorie} />
      </div>
    </section>
  );
}
