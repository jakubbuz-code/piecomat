import Link from "next/link";
import { Kafel, Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { klikniecieWgMiejsca, najczesciejKlikane, statystykiSklepow } from "@/lib/gdzieKupic/serwer";
import { dodajZrodlo } from "./akcje";
import { etykietaRodzaju, PolaZrodla } from "./PolaZrodla";

const etykietaMiejsca: Record<string, string> = { karta: "karta modelu", lista: "lista / porównywarka", dobor: "wynik doboru", pasek: "pasek na telefonie", nieznane: "nieznane" };

export default async function GdzieKupicPanel() {
  if (!bazaDostepna()) {
    return (
      <>
        <TytulPanelu tytul="Gdzie kupić – sklepy i kliknięcia" opis="Oferty sklepów partnerskich i przejścia do sklepów." />
        <KomunikatDemo>Panel ofert wymaga bazy danych. W podglądzie bez bazy strona pokazuje tylko oferty pokazowe wyliczone w kodzie.</KomunikatDemo>
      </>
    );
  }
  const [sklepy, top, miejsca] = await Promise.all([statystykiSklepow(), najczesciejKlikane(), klikniecieWgMiejsca()]);
  const suma = (k: "dni7" | "dni30" | "razem") => sklepy.reduce((a, s) => a + s[k], 0);
  const kolejka = sklepy.reduce((a, s) => a + s.kolejka, 0);
  return (
    <>
      <TytulPanelu
        tytul="Gdzie kupić – sklepy i kliknięcia"
        opis="Oferty sklepów partnerskich (linki afiliacyjne) i przejścia do sklepów. Odrębne od leadów instalacyjnych."
        akcje={<Link href="/panel/gdzie-kupic/dopasowania" className="przycisk-drugi">Kolejka dopasowań {kolejka > 0 && <Odznaka rodzaj="weryfikacja">{kolejka}</Odznaka>}</Link>}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Kafel etykieta="Przejścia do sklepów – 7 dni" wartosc={suma("dni7")} />
        <Kafel etykieta="Przejścia do sklepów – 30 dni" wartosc={suma("dni30")} />
        <Kafel etykieta="Przejścia łącznie" wartosc={suma("razem")} opis="Bez robotów i powtórzeń (limit na godzinę). Bez danych osobowych." />
      </div>

      <Sekcja tytul="Sklepy (źródła ofert)" opis="Kliknięcia to przejścia z Piecomatu; zakupy i prowizje rozlicza sieć partnerska albo sklep.">
        <Tabela naglowki={["Sklep", "Rodzaj", "Aktywne oferty", "Do dopasowania", "Kliknięcia 7 / 30 dni", "Ostatni import", "Status"]}>
          {sklepy.map((s) => (
            <tr key={s.zrodloId}>
              <td className="px-4 py-3"><Link href={`/panel/gdzie-kupic/${s.zrodloId}`} className="link font-semibold">{s.sklep}</Link> {s.demo && <Demo />}</td>
              <td className="px-4 py-3">{etykietaRodzaju[s.rodzaj]}</td>
              <td className="px-4 py-3">{s.oferty}</td>
              <td className="px-4 py-3">{s.kolejka}</td>
              <td className="px-4 py-3">{s.dni7} / {s.dni30}</td>
              <td className="px-4 py-3">{s.ostatniImport ? dataGodzina(s.ostatniImport) : "—"}</td>
              <td className="px-4 py-3">{s.aktywne ? <Odznaka rodzaj="ok">aktywne</Odznaka> : <Odznaka>wyłączone</Odznaka>}</td>
            </tr>
          ))}
          {!sklepy.length && <tr><td className="px-4 py-3 text-pomocniczy" colSpan={7}>Brak sklepów. Dodaj pierwszy poniżej.</td></tr>}
        </Tabela>
      </Sekcja>

      <div className="grid gap-6 lg:grid-cols-2">
        <Sekcja tytul="Najczęściej klikane modele (30 dni)">
          <Tabela naglowki={["Model", "Kliknięcia"]}>
            {top.map((t) => <tr key={t.slug || t.nazwa}><td className="px-4 py-3">{t.slug ? <Link href={`/produkty/${t.slug}`} className="link">{t.nazwa}</Link> : t.nazwa}</td><td className="px-4 py-3">{t.klikniecia}</td></tr>)}
            {!top.length && <tr><td className="px-4 py-3 text-pomocniczy" colSpan={2}>Brak kliknięć.</td></tr>}
          </Tabela>
        </Sekcja>
        <Sekcja tytul="Skąd klikają (30 dni)">
          <Tabela naglowki={["Miejsce na stronie", "Kliknięcia"]}>
            {miejsca.map((m) => <tr key={m.miejsce}><td className="px-4 py-3">{etykietaMiejsca[m.miejsce] ?? m.miejsce}</td><td className="px-4 py-3">{m.klikniecia}</td></tr>)}
            {!miejsca.length && <tr><td className="px-4 py-3 text-pomocniczy" colSpan={2}>Brak kliknięć.</td></tr>}
          </Tabela>
        </Sekcja>
      </div>

      <Sekcja tytul="Dodaj sklep" opis="Jeden sklep = jedno źródło ofert. Feed najlepiej w formacie Ceneo XML (większość polskich sklepów już go ma).">
        <div className="karta p-5">
          <FormularzAkcji akcja={dodajZrodlo} przycisk="Dodaj sklep">
            <PolaZrodla />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="demo" className="h-4 w-4" /> Dane pokazowe (demo)</label>
          </FormularzAkcji>
        </div>
      </Sekcja>
    </>
  );
}
