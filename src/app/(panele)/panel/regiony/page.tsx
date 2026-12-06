import { Kafel, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { DoWeryfikacji } from "@/components/ui/Odznaka";
import { bazaDostepna } from "@/lib/db";
import { statystykiRegionow } from "@/lib/regiony/serwer";
import { importujPlikKodow } from "./akcje";

export const dynamic = "force-dynamic";

export default async function Regiony() {
  if (!bazaDostepna()) return <><TytulPanelu tytul="Kody pocztowe i regiony" /><KomunikatDemo>Bez bazy danych działa tylko pokazowe mapowanie kilku kodów.</KomunikatDemo></>;
  const st = await statystykiRegionow();
  return (
    <>
      <TytulPanelu tytul="Kody pocztowe i regiony" opis="Słownik kod pocztowy → gmina → powiat → województwo (TERYT). Na nim opiera się przydział instalatora, cennik regionalny, przepisy antysmogowe i strefa klimatyczna." />
      <div className="mt-4 grid gap-4 sm:grid-cols-4">
        <Kafel etykieta="Kody pocztowe" wartosc={st.kody} />
        <Kafel etykieta="Gminy" wartosc={st.gminy} />
        <Kafel etykieta="Powiaty" wartosc={st.powiaty} />
        <Kafel etykieta="Gminy bez strefy klimatycznej" wartosc={<span className="flex items-center gap-2">{st.bezStrefy}{st.bezStrefy > 0 && <DoWeryfikacji />}</span>} />
      </div>
      {st.kody === 0 && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Słownik jest pusty: każdy kod pocztowy jest nieznany, zapytania trafiają do kolejki ręcznej, a wycena pokazuje „wycena po kontakcie”. Wgraj plik kodów (Poczta Polska PNA + TERYT GUS).</p>}
      <Sekcja tytul="Import pliku kodów" opis="CSV w UTF-8, separator „;” lub „,”. Kolejne importy aktualizują istniejące kody (upsert).">
        <pre className="mb-4 overflow-x-auto rounded-xl bg-white p-4 text-xs">kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo;strefa_klimatyczna{"\n"}00-001;1465011;Warszawa;Warszawa;mazowieckie;</pre>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-pomocniczy">
          <li>teryt_gminy – 7 cyfr; województwo (2 pierwsze cyfry) musi zgadzać się z nazwą województwa.</li>
          <li>strefa_klimatyczna – opcjonalnie, tylko z normy; puste pole nie kasuje strefy wpisanej wcześniej i oznacza „do weryfikacji”.</li>
          <li>Przydziały na powiat porównują nazwę powiatu bez rozróżniania wielkości liter.</li>
          <li>Kod z różnymi gminami (TERYT) w pliku = konflikt: kod nie jest mapowany (zapytania z niego trafiają do kolejki ręcznej), a jego wcześniejsze mapowanie jest usuwane. Błędy podają numer linii pliku.</li>
        </ul>
        <FormularzAkcji akcja={importujPlikKodow} przycisk="Importuj kody">
          <label className="etykieta" htmlFor="plik">Plik CSV</label>
          <input id="plik" name="plik" type="file" accept=".csv,text/csv" className="pole py-2" required />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tryb" value="podglad" defaultChecked /> Tylko podgląd (bez zapisu): liczby, błędne linie i konflikty kodów</label>
        </FormularzAkcji>
      </Sekcja>
    </>
  );
}
