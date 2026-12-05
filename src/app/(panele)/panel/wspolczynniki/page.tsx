import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzWspolczynnika, PrzyciskAkcji } from "@/components/panel/silnik/Formularze";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { konfiguracja, type Zrodlo } from "@/lib/konfiguracja";
import { dataGodzina, wartosc } from "@/lib/format";
import { zapisyWspolczynnikow } from "@/lib/silnik/serwer";
import { etykietyZrodel, grupyWspolczynnikow, rozwiazGrupe, type DefinicjaGrupy, type PolaGrupy, type ZrodloWspolczynnika } from "@/lib/silnik/wspolczynniki";
import { odrzucSzkicWspolczynnika, wycofajWspolczynnik, zapiszSzkicWspolczynnika, zatwierdzWspolczynnik } from "./akcje";

export const dynamic = "force-dynamic";

const rodzajZrodla: Record<ZrodloWspolczynnika, "ok" | "zum" | "demo" | "weryfikacja"> = { nadzor: "ok", spec: "zum", demo: "demo", brak: "weryfikacja" };
const rodzajInnych: Record<Zrodlo, "zum" | "demo" | "partner"> = { spec: "zum", demo: "demo", nadzor: "partner" };

function pokazPole(def: DefinicjaGrupy, pole: string, v: PolaGrupy[string]) {
  const p = def.pola.find((x) => x.pole === pole)!;
  if (v == null) return <span className="text-amber-800">do weryfikacji</span>;
  if (p.opcje) return p.opcje.find((o) => o.wartosc === v)?.etykieta ?? String(v);
  return wartosc(v as number, p.jednostka);
}

function pokazInne(v: unknown): string {
  if (v == null) return "do uzupełnienia";
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return wartosc(v);
  return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}: ${String(x)}`).join("; ");
}

export default async function Wspolczynniki() {
  await wymagajRoli("nadzor", "admin");
  const baza = bazaDostepna();
  const zapisy = baza ? await zapisyWspolczynnikow() : {};

  return (
    <>
      <TytulPanelu tytul="Współczynniki doboru" opis="Wartości uśrednione silnika doboru C.O. + C.W.U. Dobór używa wyłącznie wartości zatwierdzonych przez nadzór techniczny; brak wartości = wynik „do weryfikacji”." akcje={!baza ? <Demo /> : undefined} />
      {!baza && <KomunikatDemo>Bez bazy danych pokazujemy wartości pokazowe fazy A (demo) – nie są zapisywane ani zatwierdzane.</KomunikatDemo>}
      <p className="mt-3 text-sm text-pomocniczy">
        Źródło: <Odznaka rodzaj="ok">zatwierdzone przez nadzór</Odznaka> <Odznaka rodzaj="zum">orientacyjne ze specyfikacji, do kalibracji</Odznaka> <Odznaka rodzaj="demo">demo</Odznaka> wartość pokazowa <Odznaka rodzaj="weryfikacja">brak – do weryfikacji</Odznaka>.
        Zapis tworzy szkic; dopiero „Zatwierdź” zmienia wynik doboru. Każda zmiana trafia do dziennika audytu.
      </p>

      <div className="mt-6 space-y-5">
        {grupyWspolczynnikow.map((g) => {
          const z = zapisy[g.klucz];
          const zatwierdzona = z?.zatwierdzil ? z : undefined;
          const r = rozwiazGrupe(g, zatwierdzona, !baza);
          return (
            <section key={g.klucz} className="karta p-5" aria-labelledby={`g-${g.klucz}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id={`g-${g.klucz}`} className="text-lg">{g.nazwa}</h2>
                  <p className="text-sm text-pomocniczy">{g.opis}</p>
                  <p className="mt-1 font-mono text-xs text-pomocniczy">{g.klucz}</p>
                </div>
                <div className="text-right text-xs text-pomocniczy">
                  <Odznaka rodzaj={rodzajZrodla[r.zrodlo]}>{etykietyZrodel[r.zrodlo]}</Odznaka>
                  {zatwierdzona && <p className="mt-1">zatwierdził: {zatwierdzona.zatwierdzil}{zatwierdzona.zatwierdzono ? `, ${dataGodzina(zatwierdzona.zatwierdzono)}` : ""}</p>}
                </div>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {g.pola.map((p) => (
                  <div key={p.pole} className="flex justify-between gap-3 border-b border-ramka py-1"><dt className="text-pomocniczy">{p.etykieta}</dt><dd className="font-semibold">{pokazPole(g, p.pole, r.pola[p.pole])}</dd></div>
                ))}
              </dl>
              {baza && zatwierdzona?.wartosc && (
                <div className="mt-3"><PrzyciskAkcji akcja={wycofajWspolczynnik} ukryte={{ klucz: g.klucz }} etykieta="Wycofaj zatwierdzoną wartość" drugi potwierdzenie="Dobór wróci do wartości ze specyfikacji albo „do weryfikacji”. Kontynuować?" /></div>
              )}
              {baza && z?.szkic && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900">Szkic do zatwierdzenia – zaproponował {z.szkic.zaproponowal}{z.szkic.kiedy ? `, ${dataGodzina(z.szkic.kiedy)}` : ""}</p>
                  {z.szkic.notatka && <p className="text-sm text-amber-900">Uzasadnienie: {z.szkic.notatka}</p>}
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    {g.pola.map((p) => (
                      <div key={p.pole} className="flex justify-between gap-3"><dt className="text-pomocniczy">{p.etykieta}</dt><dd className="font-semibold">{pokazPole(g, p.pole, z.szkic!.wartosc[p.pole] ?? null)}</dd></div>
                    ))}
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <PrzyciskAkcji akcja={zatwierdzWspolczynnik} ukryte={{ klucz: g.klucz, szkic: z.szkic.kiedy }} etykieta="Zatwierdź" />
                    <PrzyciskAkcji akcja={odrzucSzkicWspolczynnika} ukryte={{ klucz: g.klucz }} etykieta="Odrzuć szkic" drugi />
                  </div>
                </div>
              )}
              {baza && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm font-semibold text-zar">Zaproponuj nowe wartości</summary>
                  <div className="mt-3">
                    <FormularzWspolczynnika akcja={zapiszSzkicWspolczynnika} klucz={g.klucz} pola={g.pola} wartosci={z?.szkic?.wartosc ?? r.pola} />
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </div>

      <Sekcja tytul="Założenia porównań" opis="Ceny energii i horyzont porównania źródeł ciepła (edytowalne przez klienta na stronie porównania).">
        <Tabela naglowki={["Założenie", "Opis", "Wartość", "Źródło"]}>
          {Object.entries(konfiguracja).map(([klucz, w]) => (
            <tr key={klucz}>
              <td className="px-4 py-3 font-mono text-xs">{klucz}</td>
              <td className="px-4 py-3">{w.opis}</td>
              <td className="px-4 py-3 text-xs">{pokazInne(w.wartosc)}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={rodzajInnych[w.zrodlo as Zrodlo]}>{w.zrodlo}</Odznaka></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Przypadki kalibracyjne z montaży" opis="Zapotrzebowanie z doboru kontra rzeczywista moc dobrana na montażu. Dane pojawią się po pierwszych montażach.">
        <Tabela naglowki={["Zapytanie", "Metraż", "Rok budowy", "Zapotrzebowanie z doboru", "Moc zamontowana", "Różnica"]}>
          <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak przypadków kalibracyjnych.</td></tr>
        </Tabela>
      </Sekcja>
    </>
  );
}
