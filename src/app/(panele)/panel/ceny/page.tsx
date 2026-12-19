import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { produkty } from "@/lib/demo/katalog";
import { cenaRynkowaPlus5, kwota } from "@/lib/format";
import { bazaDostepna } from "@/lib/db";
import { CenyZBazy } from "./CenyZBazy";

const kolumny = ["ean", "kod_producenta", "producent", "model", "cena_zakupu_netto", "cena_katalogowa_brutto", "waluta", "data"];
const historia = [
  { data: "2026-11-02", opis: "Import pokazowy – cennik katalogowy", zmiana: "demo" },
  { data: "2026-10-01", opis: "Ręczne ustawienie cen pokazowych", zmiana: "demo" },
];

function CenyDemo() {
  const srednia = 20000;
  return (
    <>
      <TytulPanelu tytul="Ceny i import" opis="Ceny produktów, źródła cen i import z hurtowni." akcje={<Demo />} />
      <KomunikatDemo />
      <Sekcja tytul="Ceny produktów">
        <Tabela naglowki={["Produkt", "Cena brutto", "Źródło ceny", "Status"]}>
          {produkty.map((p) => (
            <tr key={p.slug}>
              <td className="px-4 py-3">{p.producent} {p.model}</td>
              <td className="px-4 py-3">{kwota(p.cenaBrutto, "brak ceny")}</td>
              <td className="px-4 py-3">{p.zrodloCeny ?? "brak danych"}</td>
              <td className="px-4 py-3">{p.demo ? <Demo /> : <Odznaka rodzaj="weryfikacja">brak ceny – do uzupełnienia</Odznaka>}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Historia cen (pokazowa)">
        <Tabela naglowki={["Data", "Zdarzenie", "Typ"]}>
          {historia.map((h) => <tr key={h.data}><td className="px-4 py-3">{h.data}</td><td className="px-4 py-3">{h.opis}</td><td className="px-4 py-3"><Demo /></td></tr>)}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Import CSV" opis="Proponowany format pliku: jeden wiersz = jeden produkt, separator średnik, kodowanie UTF-8.">
        <form className="karta space-y-4 p-5">
          <div className="overflow-x-auto"><code className="block rounded-xl bg-popiol p-3 text-xs whitespace-nowrap">{kolumny.join(";")}</code></div>
          <div><label className="etykieta" htmlFor="plik">Plik CSV</label><input id="plik" type="file" accept=".csv" className="pole py-3" /></div>
          <PrzyciskDemo>Importuj (podgląd zmian)</PrzyciskDemo>
        </form>
      </Sekcja>
      <Sekcja tytul="Adaptery hurtowni">
        <ul className="grid gap-3 sm:grid-cols-2">
          {["Hydro-Term", "Hydrobud"].map((h) => (
            <li key={h} className="karta flex items-center justify-between p-4"><span className="font-semibold">{h}</span><Odznaka rodzaj="weryfikacja">oczekuje na plik</Odznaka></li>
          ))}
        </ul>
      </Sekcja>
      <Sekcja tytul="Średnia cena rynkowa" opis="Cena prezentowana = średnia cena rynkowa + 5%, zaokrąglona w górę do 10 zł.">
        <div className="karta flex flex-wrap items-end gap-6 p-5">
          <div><label className="etykieta" htmlFor="srednia">Średnia cena rynkowa (zł)</label><input id="srednia" type="number" className="pole w-56" defaultValue={srednia} /></div>
          <div><p className="text-sm text-pomocniczy">Podgląd (+5%, w górę do 10 zł)</p><p className="font-naglowek text-2xl font-extrabold">{kwota(cenaRynkowaPlus5(srednia))}</p><p className="text-xs text-pomocniczy">Wartość przykładowa <Demo /></p></div>
          <PrzyciskDemo drugi>Zapisz</PrzyciskDemo>
        </div>
      </Sekcja>
    </>
  );
}

export default async function Ceny() {
  return bazaDostepna() ? <CenyZBazy /> : <CenyDemo />;
}
