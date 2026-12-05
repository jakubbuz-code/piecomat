import { Demo } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Przelacznik, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { konfiguracja } from "@/lib/konfiguracja";
import { bazaDostepna, db } from "@/lib/db";
import { KLUCZ_USTAWIEN, wczytajUstawienia } from "@/lib/czasReakcji/serwer";
import { FormularzCzasu } from "./FormularzCzasu";

export const dynamic = "force-dynamic";

const moduly = [
  { n: "15a Czas reakcji instalatora", w: true }, { n: "15b Opinie", w: false }, { n: "15c Przeglądy", w: false },
  { n: "15d Wnioski o dotacje", w: false }, { n: "15e Finansowanie", w: false }, { n: "15f Oferty dodatkowe", w: false },
  { n: "15g Reklamy", w: false }, { n: "15i Portfel / KSeF", w: false }, { n: "15j Centralka", w: false },
  { n: "SMS przy podwyższonym ryzyku", w: false },
];
const retencja = ["Zapytania i dane klienta", "Zdjęcia domu", "Zgody marketingowe", "Logi dostarczenia", "Nagrania rozmów (centralka)"];

export default async function Moduly() {
  const g = konfiguracja.godzinyCallCenter.wartosc;
  const baza = bazaDostepna();
  const czas = baza ? await wczytajUstawienia() : null;
  const wpis = baza ? await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN } }) : null;
  return (
    <>
      <TytulPanelu tytul="Moduły i przełączniki" opis="Włączanie funkcji opcjonalnych." akcje={<Demo />} />
      {czas && (
        <Sekcja tytul="15a Czas reakcji instalatora" opis="Limit na przyjęcie zapytania. Po jego upływie zapytanie przechodzi do kolejnej firmy z regionu (wg kolejności przydziałów) albo do kolejki ręcznej. Klient nie widzi przekazania.">
          <FormularzCzasu ustawienia={czas} zatwierdzil={wpis?.zatwierdzil ?? null} />
        </Sekcja>
      )}
      <KomunikatDemo />
      <Sekcja tytul="Moduły">
        <form className="karta divide-y divide-ramka px-5">
          {moduly.map((m) => <Przelacznik key={m.n} nazwa={m.n} wlaczony={m.w} />)}
          <div className="py-4"><PrzyciskDemo>Zapisz</PrzyciskDemo></div>
        </form>
      </Sekcja>
      <Sekcja tytul="Godziny call center">
        <div className="karta p-5 text-sm">
          <p className="font-semibold">{g.od}–{g.do}, {g.dni}</p>
          <p className="mt-1 text-pomocniczy">Poza godzinami zapytania trafiają do kolejki na następny dzień roboczy.</p>
        </div>
      </Sekcja>
      <Sekcja tytul="Okresy retencji RODO" opis="Okresy przechowywania do ustalenia z inspektorem ochrony danych.">
        <Tabela naglowki={["Rodzaj danych", "Okres (miesiące)"]}>
          {retencja.map((r, i) => <tr key={r}><td className="px-4 py-3">{r}</td><td className="px-4 py-3"><label className="sr-only" htmlFor={`ret${i}`}>Okres dla: {r}</label><input id={`ret${i}`} type="number" className="pole min-h-10 w-40" placeholder="do ustalenia" /></td></tr>)}
        </Tabela>
      </Sekcja>
    </>
  );
}
