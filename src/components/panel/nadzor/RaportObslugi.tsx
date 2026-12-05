import { bazaDostepna, db } from "@/lib/db";
import { PolePoziom } from "@/components/panel/nadzor/Wspolne";
import { lejek } from "@/lib/sciezka/lejek";
import { liczbyEtapow } from "@/lib/sciezka/serwer";
import { wczytajModul } from "@/lib/moduly/serwer";
import { nazwaEtapu } from "@/lib/wnioski/reguly";
import { ETYKIETY_SERWISU } from "@/lib/przeglady/reguly";
import { ETYKIETY_OPINII } from "@/lib/opinie/reguly";

type Zakres = { odS: string; doS: string; od: Date; doWyl: Date };

function Liczby({ tytul, pozycje, uwaga }: { tytul: string; pozycje: { nazwa: string; liczba: number }[]; uwaga?: string }) {
  const max = Math.max(1, ...pozycje.map((p) => p.liczba));
  return (
    <div className="karta space-y-3 p-5">
      <h3 className="text-base">{tytul}</h3>
      {pozycje.length === 0 ? <p className="text-sm text-pomocniczy">Brak danych.</p> : pozycje.map((p) => <PolePoziom key={p.nazwa} etykieta={p.nazwa} procent={(p.liczba / max) * 100} wartosc={p.liczba} />)}
      {uwaga && <p className="text-xs text-pomocniczy">{uwaga}</p>}
    </div>
  );
}

/** Raport 15h – konwersja ścieżki (zdarzenia bez danych osobowych), wnioski o dotację, przeglądy, opinie. */
export async function RaportObslugi({ zakres }: { zakres: Zakres }) {
  if (!bazaDostepna()) return null;
  const okres = { gte: zakres.od, lt: zakres.doWyl };
  const [etapy, uWn, wnioski, instalacje, przypomnienia, serwis, opinie, finansowanie] = await Promise.all([
    liczbyEtapow(zakres.od, zakres.doWyl), wczytajModul("wnioski"),
    db().wniosekDotacji.groupBy({ by: ["etap"], where: { utworzono: okres }, _count: { _all: true } }),
    db().instalacja.count({ where: { dataMontazu: okres } }),
    db().przypomnieniePrzegladu.count({ where: { wyslano: okres } }),
    db().zapytanieSerwisowe.groupBy({ by: ["status"], where: { utworzono: okres }, _count: { _all: true } }),
    db().opinia.groupBy({ by: ["status"], where: { utworzono: okres }, _count: { _all: true }, _avg: { ocena: true } }),
    db().wniosekFinansowania.count({ where: { utworzono: okres } }),
  ]);
  const l = lejek(etapy);
  const max = Math.max(1, ...l.map((e) => e.liczba));
  return (
    <section className="mb-10">
      <h2 className="text-xl">Konwersja ścieżki i obsługa po zapytaniu ({zakres.odS} – {zakres.doS})</h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="karta space-y-3 p-5">
          <h3 className="text-base">Ścieżka: start doboru → montaż</h3>
          {l.map((e) => <PolePoziom key={e.etap} etykieta={e.nazwa} procent={(e.liczba / max) * 100} wartosc={`${e.liczba}${e.procentPoprzedniego != null ? ` (${e.procentPoprzedniego.toLocaleString("pl-PL")}%)` : ""}`} />)}
          <p className="text-xs text-pomocniczy">Zdarzenia zapisywane bez danych osobowych (bez IP, ciasteczek i identyfikatorów) – liczby wyświetleń etapów, nie unikalnych osób. W nawiasie: przejście z poprzedniego etapu.</p>
        </div>
        <Liczby tytul="Wnioski o dotację wg etapu" pozycje={wnioski.map((w) => ({ nazwa: nazwaEtapu(uWn, w.etap), liczba: w._count._all }))} />
        <Liczby tytul="Przeglądy" pozycje={[{ nazwa: "Zapisane montaże", liczba: instalacje }, { nazwa: "Wysłane przypomnienia", liczba: przypomnienia }, ...serwis.map((s) => ({ nazwa: `Serwis: ${ETYKIETY_SERWISU[s.status]}`, liczba: s._count._all }))]} />
        <Liczby tytul="Opinie i finansowanie" pozycje={[...opinie.map((o) => ({ nazwa: `Opinie: ${ETYKIETY_OPINII[o.status]} (śr. ${o._avg.ocena?.toFixed(1) ?? "–"})`, liczba: o._count._all })), { nazwa: "Wnioski do partnera finansowego", liczba: finansowanie }]}
          uwaga="Średnia ocen tylko do użytku wewnętrznego – nie wpływa na ranking, dopóki moduł opinii jest wyłączony." />
      </div>
    </section>
  );
}
