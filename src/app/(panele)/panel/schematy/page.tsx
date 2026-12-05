import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PrzyciskDemo, SwiatloLicencji } from "@/components/panel/nadzor/Wspolne";
import { kategoria, regulySchematow } from "@/lib/demo/katalog";

export default function Schematy() {
  return (
    <>
      <TytulPanelu tytul="Schematy producentów" opis="Reguły doboru osprzętu na podstawie schematów montażowych." akcje={<Demo />} />
      <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
        Niezatwierdzony schemat nie jest używany w doborze ani w wycenie. Reguła zaczyna działać dopiero po zatwierdzeniu przez nadzór techniczny.
      </p>
      <KomunikatDemo />
      <ul className="mt-6 space-y-4">
        {regulySchematow.map((r) => (
          <li key={r.id} className="karta p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg">{r.nazwa} {r.demo && <Demo />}</h2>
                <p className="text-sm text-pomocniczy">{r.producent} · {r.kategorie.map((k) => kategoria(k)?.nazwa ?? k).join(", ")} · warunki: {r.warunki}</p>
              </div>
              <div className="flex items-center gap-2">
                {r.zatwierdzony ? <Odznaka rodzaj="partner">zatwierdzony ({r.zatwierdzil})</Odznaka> : <Odznaka rodzaj="blad">niezatwierdzony – nieużywany</Odznaka>}
                {r.zatwierdzony ? <PrzyciskDemo drugi>Cofnij</PrzyciskDemo> : <PrzyciskDemo>Zatwierdź</PrzyciskDemo>}
              </div>
            </div>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="text-sm">Elementy</h3>
                <ul className="mt-1 list-inside list-disc text-sm">{r.elementy.map((e, i) => <li key={i}>{e.ilosc} × {e.opis} <span className="text-pomocniczy">({e.rodzaj})</span></li>)}</ul>
              </div>
              <div>
                <h3 className="text-sm">Źródło</h3>
                <p className="mt-1 text-sm">{r.zrodlo.dokument}, strona {r.zrodlo.strona ?? "brak danych"}</p>
                <p className="mt-1 text-sm">Licencja: <SwiatloLicencji licencja={r.zrodlo.licencja} /></p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
