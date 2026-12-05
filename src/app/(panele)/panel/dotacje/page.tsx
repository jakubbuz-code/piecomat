import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Przelacznik, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { wojewodztwa } from "@/lib/demo/regiony";

const reguly = ["Próg dochodowy – poziom podstawowy", "Próg dochodowy – poziom podwyższony", "Próg dochodowy – poziom najwyższy", "Maksymalna kwota dotacji", "Wymóg listy ZUM", "Data od", "Data do"];

export default function Dotacje() {
  return (
    <>
      <TytulPanelu tytul="Dotacje i antysmog" opis="Wersjonowana tabela reguł programu Czyste Powietrze oraz reguły antysmogowe." akcje={<Demo />} />
      <KomunikatDemo>W wersji pokazowej zmiany nie są zapisywane. Pola reguł są celowo puste – nie wpisujemy kwot ani progów spoza dokumentów.</KomunikatDemo>
      <Sekcja tytul="Czyste Powietrze – reguły (wersja robocza)">
        <p className="mb-3 rounded-xl border border-dotacja/25 bg-dotacja/10 px-4 py-3 text-sm text-dotacja">Uzupełnić z dokumentów NFOŚiGW. Do czasu uzupełnienia kwoty dotacji nie są pokazywane użytkownikom.</p>
        <form className="karta p-5">
          <div className="flex flex-wrap items-center gap-3"><Odznaka rodzaj="weryfikacja">wersja robocza</Odznaka><span className="text-sm text-pomocniczy">Wersja reguł: brak danych</span></div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {reguly.map((r, i) => (
              <div key={r}><label className="etykieta" htmlFor={`r${i}`}>{r}</label><input id={`r${i}`} className="pole" placeholder="do uzupełnienia" /></div>
            ))}
          </div>
          <div className="mt-4"><PrzyciskDemo drugi>Zapisz wersję roboczą</PrzyciskDemo></div>
        </form>
      </Sekcja>
      <Sekcja tytul="Flagi kwalifikowalności">
        <div className="karta divide-y divide-ramka p-5">
          <Przelacznik nazwa="Od 1.01.2027 brak wsparcia ogrzewania elektrycznego innego niż pompy ciepła" wlaczony opis="Reguła ze specyfikacji; wymaga potwierdzenia w dokumentach programu." />
          <Przelacznik nazwa="Kotły gazowe niewspierane" wlaczony />
          <Przelacznik nazwa="Zestaw bez montażu kwalifikowalny do dotacji" wlaczony={false} opis="Domyślnie nie." />
        </div>
      </Sekcja>
      <Sekcja tytul="Reguły antysmogowe per województwo" opis="Do uzupełnienia z uchwał sejmików.">
        <Tabela naglowki={["Województwo", "Uchwała", "Zakaz paliw / klasa kotła", "Terminy", "Źródło"]}>
          {wojewodztwa.map((w) => (
            <tr key={w.id}><td className="px-4 py-3">{w.nazwa}</td><td className="px-4 py-3 text-pomocniczy">do uzupełnienia</td><td className="px-4 py-3 text-pomocniczy">do uzupełnienia</td><td className="px-4 py-3 text-pomocniczy">do uzupełnienia</td><td className="px-4 py-3 text-pomocniczy">—</td></tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
