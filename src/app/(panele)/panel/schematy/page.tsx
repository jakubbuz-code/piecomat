import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja, SwiatloLicencji } from "@/components/panel/nadzor/Wspolne";
import { FormularzSchematu, PrzyciskAkcji, type PolaSchematu } from "@/components/panel/silnik/Formularze";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { kategoria, kategorie, osprzet, produkty } from "@/lib/demo/katalog";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import {
  brakiDoZatwierdzenia, elementyNaTekst, etykietyStatusuSchematu, opisOgrzewan, rodzajeElementow, zatwierdzony, type RegulaSchematu, type StatusSchematu,
} from "@/lib/silnik/schematy";
import { wycofajSchemat, zapiszSchemat, zatwierdzSchemat } from "./akcje";

export const dynamic = "force-dynamic";

const rodzajStatusu: Record<StatusSchematu, "ok" | "weryfikacja" | "blad"> = { zatwierdzony: "ok", szkic: "weryfikacja", wycofany: "blad" };

const pustySchemat: PolaSchematu = {
  id: "", nazwa: "", producent: "", kategorie: [], produkty: "", ogrzewanie: [], uklad: "", warunkiOpis: "", elementy: "",
  zrodloDokument: "", zrodloUrl: "", zrodloStrona: "", zrodloData: "", licencja: "CZERWONY", notatka: "",
};

const naPola = (r: RegulaSchematu): PolaSchematu => ({
  id: r.id, nazwa: r.nazwa, producent: r.producent, kategorie: r.kategorie, produkty: r.produkty.join(", "), ogrzewanie: r.warunki.ogrzewanie,
  uklad: r.warunki.uklad ?? "", warunkiOpis: r.warunki.opis, elementy: elementyNaTekst(r.elementy), zrodloDokument: r.zrodlo.dokument ?? "",
  zrodloUrl: r.zrodlo.url ?? "", zrodloStrona: r.zrodlo.strona == null ? "" : String(r.zrodlo.strona), zrodloData: r.zrodlo.data ?? "",
  licencja: r.zrodlo.licencja.toUpperCase(), notatka: r.notatka ?? "",
});

export default async function Schematy({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await wymagajRoli("nadzor", "admin");
  const baza = bazaDostepna();
  const sp = await searchParams;
  const wszystkie = await schematyDoDoboru();
  const filtr = (["szkic", "zatwierdzony", "wycofany"] as const).find((s) => s === sp.status);
  const lista = filtr ? wszystkie.filter((r) => r.status === filtr) : wszystkie;
  const liczba = (s: StatusSchematu) => wszystkie.filter((r) => r.status === s).length;
  // Podpowiedź producentów (datalist): z katalogu urządzeń i istniejących schematów; dopasowanie i tak bez rozróżniania wielkości liter.
  const producenci = [...new Map([...produkty.map((p) => p.producent), ...wszystkie.map((r) => r.producent)]
    .map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean).map((x) => [x.toLocaleLowerCase("pl"), x] as const)).values()].sort((a, b) => a.localeCompare(b, "pl"));

  return (
    <>
      <TytulPanelu tytul="Schematy producentów" opis="Reguły doboru osprzętu na podstawie schematów hydraulicznych i montażowych producentów (sekcja 8)." akcje={!baza ? <Demo /> : undefined} />
      <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
        Niezatwierdzony schemat nie jest używany w doborze ani w wycenie. Reguła zaczyna działać dopiero po zatwierdzeniu przez nadzór techniczny; każda zmiana treści wymaga ponownego zatwierdzenia.
      </p>
      {!baza && <KomunikatDemo>Bez bazy danych pokazujemy schematy pokazowe fazy A – bez zapisu i zatwierdzania.</KomunikatDemo>}
      <nav className="mt-2 flex flex-wrap gap-2 text-sm" aria-label="Filtr statusu">
        <a className={`rounded-full border px-3 py-1 ${!filtr ? "border-granat bg-granat text-biel" : "border-ramka"}`} href="/panel/schematy">wszystkie ({wszystkie.length})</a>
        {(["szkic", "zatwierdzony", "wycofany"] as const).map((s) => (
          <a key={s} className={`rounded-full border px-3 py-1 ${filtr === s ? "border-granat bg-granat text-biel" : "border-ramka"}`} href={`/panel/schematy?status=${s}`}>{s} ({liczba(s)})</a>
        ))}
      </nav>

      <ul className="mt-6 space-y-4">
        {lista.length === 0 && <li className="karta p-5 text-sm text-pomocniczy">Brak schematów. Dodaj szkic poniżej – na podstawie dokumentu producenta (DTR, katalog schematów) ze stroną.</li>}
        {lista.map((r) => {
          const braki = brakiDoZatwierdzenia(r);
          return (
            <li key={r.id} className="karta p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg">{r.nazwa} {r.demo && <Demo />}</h2>
                  <p className="text-sm text-pomocniczy">
                    {r.producent} · {r.kategorie.map((k) => kategoria(k)?.nazwa ?? k).join(", ") || "brak kategorii"}
                    {r.produkty.length > 0 && <> · modele: {r.produkty.join(", ")}</>}
                  </p>
                  <p className="text-sm text-pomocniczy">
                    Warunki: {r.warunki.ogrzewanie.length ? opisOgrzewan(r.warunki.ogrzewanie) : "dowolne ogrzewanie"}
                    {r.warunki.uklad && <> · tylko układ {r.warunki.uklad === "otwarty" ? "otwarty" : "zamknięty"}</>}
                    {r.warunki.opis && <> · {r.warunki.opis}</>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Odznaka rodzaj={rodzajStatusu[r.status]}>{zatwierdzony(r) ? `zatwierdzony (${r.zatwierdzil})` : etykietyStatusuSchematu[r.status]}</Odznaka>
                  {baza && r.status !== "zatwierdzony" && <PrzyciskAkcji akcja={zatwierdzSchemat} ukryte={{ id: r.id }} etykieta="Zatwierdź" />}
                  {baza && r.status === "zatwierdzony" && <PrzyciskAkcji akcja={wycofajSchemat} ukryte={{ id: r.id }} etykieta="Wycofaj" drugi potwierdzenie="Schemat przestanie być używany w doborze. Kontynuować?" />}
                </div>
              </div>
              {r.status !== "zatwierdzony" && braki.length > 0 && <p className="mt-2 text-sm text-amber-800">Przed zatwierdzeniem uzupełnij: {braki.join(" ")}</p>}
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="text-sm">Elementy</h3>
                  <ul className="mt-1 list-inside list-disc text-sm">
                    {r.elementy.map((e, i) => (
                      <li key={i}>{e.ilosc} × {e.opis} <span className="text-pomocniczy">({e.rodzaj}{e.pojemnoscL ? `, min. ${e.pojemnoscL} l` : ""}{e.osprzet ? `, narzucony: ${e.osprzet}` : ""})</span></li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-sm">Źródło</h3>
                  <p className="mt-1 text-sm">
                    {r.zrodlo.url ? <a className="link" href={r.zrodlo.url} target="_blank" rel="noopener noreferrer">{r.zrodlo.dokument ?? r.zrodlo.url}</a> : r.zrodlo.dokument ?? "brak dokumentu"}
                    , strona {r.zrodlo.strona ?? "brak danych"}{r.zrodlo.data ? `, ${r.zrodlo.data}` : ""}
                  </p>
                  <p className="mt-1 text-sm">Licencja grafiki: <SwiatloLicencji licencja={r.zrodlo.licencja} /></p>
                  {r.przygotowal && <p className="mt-1 text-xs text-pomocniczy">Przygotował: {r.przygotowal}</p>}
                  {r.notatka && <p className="mt-1 text-xs text-pomocniczy">{r.notatka}</p>}
                </div>
              </div>
              {baza && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm font-semibold text-zar">Edytuj (zmiana wraca do szkicu)</summary>
                  <div className="mt-3"><FormularzSchematu akcja={zapiszSchemat} dane={naPola(r)} kategorie={kategorie} rodzaje={[...rodzajeElementow]} producenci={producenci} /></div>
                </details>
              )}
            </li>
          );
        })}
      </ul>

      {baza && (
        <Sekcja tytul="Nowy schemat (szkic)" opis="Wpisz tylko to, co jest w dokumencie producenta. Pojemności bez dokumentu zostaw puste – silnik użyje danych z karty urządzenia albo oznaczy „do weryfikacji”.">
          <FormularzSchematu akcja={zapiszSchemat} dane={pustySchemat} kategorie={kategorie} rodzaje={[...rodzajeElementow]} producenci={producenci} />
        </Sekcja>
      )}

      <Sekcja tytul="Osprzęt w bazie" opis="Silnik dobiera osprzęt do elementów schematu w trzech wersjach (budżet / średnia / premium), chyba że producent narzuca konkretny element (slug).">
        <ul className="karta grid gap-1 p-5 text-sm sm:grid-cols-2">
          {osprzet.map((o) => <li key={o.slug}><span className="font-mono text-xs">{o.slug}</span> – {o.nazwa} ({o.rodzaj}, {o.klasa}){o.demo && <> <Demo /></>}</li>)}
        </ul>
      </Sekcja>
    </>
  );
}
