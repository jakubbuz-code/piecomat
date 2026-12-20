import Link from "next/link";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { bazaDostepna } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { KOLUMNY_PODSTAWOWE } from "@/lib/produkty/import";
import { kategorieImportu, LIMIT_PLIKU_IMPORTU } from "@/lib/produkty/importSerwer";
import { ImportUrzadzen } from "./ImportUrzadzen";

export const dynamic = "force-dynamic";

const OPIS_KOLUMN: Record<(typeof KOLUMNY_PODSTAWOWE)[number], string> = {
  producent: "nazwa producenta (wymagane); brakujący producent zostanie dodany",
  model: "model urządzenia (wymagane)",
  kategoria: "slug kategorii z listy w szablonie (wymagane)",
  kod_producenta: "kod katalogowy producenta – do dopasowania cenników",
  ean: "EAN/GTIN (8, 12, 13 lub 14 cyfr) – kolumnę w Excelu ustaw jako Tekst",
  moc_nominalna_kw: "kW, przecinek dziesiętny",
  moc_min_kw: "kW; musi być ≤ mocy nominalnej",
  moc_max_kw: "kW; musi być ≥ mocy nominalnej",
  klasa_energetyczna: "np. z etykiety EPREL",
  lista_zum: "tak / nie / puste (= nieznane)",
  ekoprojekt: "tak / nie / puste",
  wymaga_3_faz: "tak / nie / puste",
  gwarancja_lata: "liczba całkowita",
  wymiary: "tekst, np. wys. × szer. × gł. w mm",
  waga_kg: "kg",
  zasilanie: "tekst, np. 230 V / 400 V",
  opis: "krótki opis",
  zrodlo_url: "wymagane, gdy wiersz ma parametry: karta techniczna, EPREL, lista ZUM",
  karta_techniczna_url: "link do karty technicznej (doda dokument)",
  dtr_url: "link do DTR / instrukcji (doda dokument)",
};

/** Masowy import urządzeń z CSV (Excel) – tylko nadzór i admin. */
export default async function ImportProduktow() {
  await wymagajRoli("admin", "nadzor");
  if (!bazaDostepna()) {
    return (<><TytulPanelu tytul="Import urządzeń z pliku" /><KomunikatDemo /><p className="mt-4">Import wymaga bazy danych.</p></>);
  }
  const kategorie = await kategorieImportu();
  return (
    <>
      <TytulPanelu tytul="Import urządzeń z pliku" opis="Wiele pomp ciepła i kotłów naraz z arkusza Excel (CSV). Najpierw podgląd bez zapisu, potem import." akcje={<Link className="link" href="/panel/produkty">← Produkty</Link>} />
      <ImportUrzadzen kategorie={kategorie.map((k) => ({ slug: k.slug, nazwa: k.nazwa, atrybuty: k.atrybuty.length }))} limitMb={LIMIT_PLIKU_IMPORTU / 1024 / 1024} />
      <Sekcja tytul="Zasady importu" opis="Puste pole = brak danych (strona pokaże „brak danych”). Nic nie jest zgadywane ani uzupełniane automatycznie.">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Dopasowanie do istniejących produktów: najpierw EAN, potem kod producenta, potem producent + model. Dopasowany produkt jest aktualizowany, nie duplikowany.</li>
          <li>Przy aktualizacji puste pole nie kasuje wartości zapisanej wcześniej (wyjątek: produkt pokazowy „demo” – nadpisywany w całości).</li>
          <li>Każdy wiersz z parametrami musi mieć <code>zrodlo_url</code> (zasada „podaj źródło”).</li>
          <li>Wszystkie importowane produkty dostają status „do weryfikacji”; wymagania kominowe pozostają „do weryfikacji” – uzupełnia się je w edycji produktu.</li>
          <li>Plik: CSV ze średnikiem, przecinkiem albo tabulatorem; UTF-8, UTF-16 lub Windows-1250. Maks. 2000 wierszy.</li>
        </ul>
      </Sekcja>
      <Sekcja tytul="Kolumny">
        <div className="karta overflow-x-auto">
          <table className="w-full text-left text-sm">
            <tbody>
              {KOLUMNY_PODSTAWOWE.map((k) => <tr key={k} className="border-b border-linia"><td className="px-3 py-2 font-mono">{k}</td><td className="px-3 py-2">{OPIS_KOLUMN[k]}</td></tr>)}
              <tr><td className="px-3 py-2 font-mono">atr:&lt;klucz&gt;</td><td className="px-3 py-2">parametr kategorii – lista kluczy poniżej</td></tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {kategorie.filter((k) => k.atrybuty.length).map((k) => (
            <div key={k.slug} className="karta p-4 text-sm">
              <p className="font-semibold">{k.nazwa} <span className="font-mono font-normal text-pomocniczy">{k.slug}</span></p>
              <ul className="mt-1">{k.atrybuty.map((a) => <li key={a.klucz}><span className="font-mono">atr:{a.klucz}</span> – {a.etykieta}</li>)}</ul>
            </div>
          ))}
        </div>
      </Sekcja>
    </>
  );
}
