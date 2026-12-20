import Link from "next/link";
import { etykietaRokuBudowy, etykietaTerminu } from "@/lib/etykiety";
import { notFound } from "next/navigation";
import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka, Demo, DoWeryfikacji } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { FormularzDemo, PrzyciskDemo } from "@/components/panel/instalator/FormularzDemo";
import { licznikCzasu, rodzajOdznaki } from "@/components/panel/instalator/pomocnicze";
import { pobierzSesje } from "@/lib/sesja";
import { zapytanie, etykietaStatusu, instalator } from "@/lib/demo/operacje";
import { kategoria } from "@/lib/demo/katalog";
import { daneZestawuZZapytania, zbudujZestaw, etykietaKlasy } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { kwota, kw, dataGodzina, wartosc } from "@/lib/format";
import { bazaDostepna } from "@/lib/db";
import { SzczegolyZBazy } from "@/components/panel/instalator/ZBazy";
import { schematyDoDoboru } from "@/lib/silnik/serwer";

const powody = ["Poza obszarem działania", "Brak mocy przerobowych", "Kategoria poza ofertą", "Klient niedostępny", "Zapytanie niepoprawne", "Inny powód"];
const statusyRecznie = [["kontakt", "Kontakt z klientem"], ["ogledziny", "Oględziny"], ["oferta", "Oferta wysłana"], ["montaz", "Montaż"], ["wygrana", "Wygrana"], ["przegrana", "Przegrana"]];

export default async function SzczegolyZapytania({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sesja = await pobierzSesje();
  const instId = sesja?.instalatorId ?? "i1";
  if (id.startsWith("PCM-") && bazaDostepna()) return <SzczegolyZBazy instalatorId={instId} numer={id} />;
  const z = zapytanie(id);
  if (!z || z.instalatorId !== instId) notFound();

  const kat = kategoria(z.kategoria);
  const firma = instalator(instId);
  const doPrzyjecia = z.status === "przydzielone";
  // Te same dane co u klienta: rodzaj ogrzewania (warunki schematu) i zasobnik C.W.U. z zapisanego doboru; brak = do weryfikacji.
  const zestaw = z.zapotrzebowanieKw != null && z.wersja
    ? zbudujZestaw({
      kategoria: z.kategoria, mocKw: z.zapotrzebowanieKw, klasa: z.wersja, woj: z.wojewodztwo, powiat: z.powiat, komin: "nie_wiem", instalatorId: instId,
      nazwaInstalatora: firma?.nazwa, stawki: await stawkiDoWyceny(z.wojewodztwo, instId), schematy: await schematyDoDoboru(),
      ...daneZestawuZZapytania(z.daneDomu, z.wynikDoboru),
    })
    : null;
  const historia = [
    { kto: "System Piecomat", kiedy: z.utworzono, co: "Utworzono zapytanie z kalkulatora" },
    { kto: "System Piecomat", kiedy: z.utworzono, co: `Przydzielono do firmy ${firma?.nazwa ?? ""}` },
    ...(doPrzyjecia ? [] : [{ kto: sesja?.imie ?? "Instalator", kiedy: z.utworzono, co: `Zmiana statusu: ${etykietaStatusu[z.status]}` }]),
  ];

  return (
    <>
      <Link href="/instalator" className="link mb-3 inline-flex items-center gap-1 text-sm"><Ikona nazwa="wstecz" className="h-4 w-4" /> Skrzynka zapytań</Link>
      <TytulPanelu tytul={`Zapytanie ${z.numer}`} opis={`${dataGodzina(z.utworzono)} · źródło: ${z.zrodlo}`}
        akcje={<div className="flex items-center gap-2"><Demo /><Odznaka rodzaj={rodzajOdznaki(z.status)}>{etykietaStatusu[z.status]}</Odznaka></div>} />

      {doPrzyjecia && <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">Czas na przyjęcie: {licznikCzasu(z.utworzono)}</p>}
      {z.status === "wygasle" && <p className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">To zapytanie wygasło.</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <div className="space-y-6">
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Dane klienta</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-pomocniczy">Imię</dt><dd className="font-semibold">{z.klient.imie}</dd></div>
              <div><dt className="text-pomocniczy">Telefon</dt>
                <dd className="font-semibold">{doPrzyjecia ? <>+48 ••• ••• ••• <span className="font-normal text-pomocniczy">(widoczny po przyjęciu)</span></> : z.klient.telefon}</dd></div>
              <div><dt className="text-pomocniczy">E-mail</dt><dd className="font-semibold">{doPrzyjecia ? "widoczny po przyjęciu" : wartosc(z.klient.email)}</dd></div>
              <div><dt className="text-pomocniczy">Lokalizacja</dt><dd className="font-semibold">{z.kodPocztowy} {z.gmina}, pow. {z.powiat}, woj. {z.wojewodztwo}</dd></div>
              <div><dt className="text-pomocniczy">Termin inwestycji</dt><dd className="font-semibold">{etykietaTerminu(z.termin)}</dd></div>
            </dl>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Dane domu i wynik doboru</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-pomocniczy">Metraż</dt><dd className="font-semibold">{z.metraz} m²</dd></div>
              <div><dt className="text-pomocniczy">Rok budowy</dt><dd className="font-semibold">{etykietaRokuBudowy(z.rokBudowy)}</dd></div>
              <div><dt className="text-pomocniczy">Kategoria</dt><dd className="font-semibold">{kat?.nazwa ?? z.kategoria}</dd></div>
              <div><dt className="text-pomocniczy">Zapotrzebowanie mocy</dt><dd className="font-semibold">{kw(z.zapotrzebowanieKw)}</dd></div>
              <div><dt className="text-pomocniczy">Wybrana wersja</dt><dd className="font-semibold">{z.wersja ? etykietaKlasy[z.wersja] : "brak"}</dd></div>
              <div><dt className="text-pomocniczy">Wycena</dt><dd className="font-semibold">{kwota(z.wycenaBrutto)}</dd></div>
              <div className="sm:col-span-2"><dt className="text-pomocniczy">Cennik użyty w wycenie</dt><dd className="font-semibold">{z.cennik}</dd></div>
            </dl>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Zestaw i BOM</h2>
            {!zestaw ? (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Nie można odtworzyć zestawu dla tego zapytania (brak mocy, wersji lub pasującego urządzenia w katalogu). Konfigurację ustali się po kontakcie.</p>
            ) : (
              <>
                <p className="mb-3 text-sm">Urządzenie: <strong>{zestaw.produkt.producent} {zestaw.produkt.model}</strong> · cennik prac: {zestaw.cennikMontazu}</p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="border-b border-ramka text-xs tracking-wide text-pomocniczy uppercase"><tr><th className="py-2 pr-3">Pozycja</th><th className="py-2 pr-3">Ilość</th><th className="py-2 pr-3">Cena</th><th className="py-2">Uwagi</th></tr></thead>
                    <tbody className="divide-y divide-ramka">
                      {zestaw.bom.map((b, i) => (
                        <tr key={i}><td className="py-2 pr-3 font-semibold">{b.nazwa}</td><td className="py-2 pr-3">{b.ilosc} {b.jednostka}</td><td className="py-2 pr-3">{kwota(b.cena)}</td><td className="py-2 text-pomocniczy">{b.uwaga ?? ""}</td></tr>
                      ))}
                    </tbody>
                    <tfoot><tr><td colSpan={2} className="pt-3 font-bold">Suma brutto</td><td colSpan={2} className="pt-3 font-bold">{kwota(zestaw.suma)}</td></tr></tfoot>
                  </table>
                </div>
                {zestaw.zalecenia.length > 0 && <p className="mt-3 text-sm text-pomocniczy">Zalecane: {zestaw.zalecenia.map((x) => x.nazwa).join(", ")}.</p>}
                {zestaw.doWeryfikacji.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm">{zestaw.doWeryfikacji.map((d) => <li key={d}><DoWeryfikacji /> {d}</li>)}</ul>
                )}
              </>
            )}
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Zdjęcia ({z.zdjecia})</h2>
            {z.zdjecia === 0 ? <p className="text-sm text-pomocniczy">Klient nie dodał zdjęć.</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Array.from({ length: z.zdjecia }, (_, i) => (
                  <li key={i} className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl bg-popiol text-xs text-pomocniczy"><Ikona nazwa="zdjecie" className="h-6 w-6" />Zdjęcie {i + 1} (placeholder)</li>
                ))}
              </ul>
            )}
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Historia zmian <Demo /></h2>
            <ol className="space-y-2 text-sm">
              {historia.map((h, i) => <li key={i} className="flex flex-wrap gap-x-3 border-l-2 border-ramka pl-3"><span className="text-pomocniczy">{dataGodzina(h.kiedy)}</span><strong>{h.kto}</strong><span>{h.co}</span></li>)}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          {doPrzyjecia && (
            <section className="karta p-5">
              <h2 className="mb-3 text-lg">Decyzja</h2>
              <FormularzDemo przycisk="Przyjmij zapytanie" komunikat="Zapytanie przyjęte (pokazowo). W wersji pokazowej zmiany nie są zapisywane." />
              <FormularzDemo przycisk="Odrzuć" drugi className="mt-4 border-t border-ramka pt-4" komunikat="Zapytanie odrzucone (pokazowo). W wersji pokazowej zmiany nie są zapisywane.">
                <label className="etykieta" htmlFor="powod">Powód odrzucenia</label>
                <select id="powod" className="pole" defaultValue={powody[0]}>{powody.map((p) => <option key={p}>{p}</option>)}</select>
              </FormularzDemo>
            </section>
          )}

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Status</h2>
            <FormularzDemo przycisk="Zmień status">
              <label className="etykieta" htmlFor="status">Nowy status</label>
              <select id="status" className="pole" defaultValue="">
                <option value="" disabled>Wybierz…</option>
                {statusyRecznie.map(([k, e]) => <option key={k} value={k}>{e}</option>)}
              </select>
            </FormularzDemo>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Weryfikacja konfiguracji</h2>
            <div className="space-y-3">
              <PrzyciskDemo drugi={false} etykieta="Zatwierdź konfigurację" wynik="Konfiguracja zatwierdzona (pokazowo). W wersji pokazowej zmiany nie są zapisywane." />
              <PrzyciskDemo etykieta="Popraw konfigurację" wynik="Edycja konfiguracji będzie dostępna w pełnej wersji. W wersji pokazowej zmiany nie są zapisywane." />
              <PrzyciskDemo etykieta="Zleć oględziny" wynik="Oględziny zlecone (pokazowo). W wersji pokazowej zmiany nie są zapisywane." />
            </div>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Kontakt</h2>
            <div className="space-y-3">
              <PrzyciskDemo etykieta="Zadzwoń przez centralkę Piecomatu" wynik="Połączenie przez centralkę – funkcja pokazowa, nic nie jest wykonywane." />
              <PrzyciskDemo etykieta="Zgłoś jako niepoprawne" wynik="Zgłoszenie zarejestrowane (pokazowo). W wersji pokazowej zmiany nie są zapisywane." />
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
