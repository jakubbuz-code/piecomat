import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { ListaSerwisu } from "@/components/panel/ListaSerwisu";
import { DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { data } from "@/lib/format";
import { ktoZmienil, wczytajModul } from "@/lib/moduly/serwer";
import { interwalPrzegladu, terminPrzegladu } from "@/lib/przeglady/reguly";
import { akcjaInterwalProduktu, akcjaSerwisNadzor, akcjaUstawieniaPrzegladow } from "../obsluga-klienta/akcje";

export const dynamic = "force-dynamic";

export default async function Przeglady() {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <><TytulPanelu tytul="Przeglądy i serwis" /><p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p></>;
  const [u, zmiana, instalacje, serwis, produkty] = await Promise.all([
    wczytajModul("przeglady"), ktoZmienil("przeglady"),
    db().instalacja.findMany({ orderBy: { dataMontazu: "desc" }, take: 200, include: { instalator: { select: { nazwa: true } }, zapytanie: { select: { numer: true } }, _count: { select: { przypomnienia: true } } } }),
    db().zapytanieSerwisowe.findMany({ orderBy: [{ status: "asc" }, { terminPrzegladu: "asc" }], take: 200, include: { instalator: { select: { nazwa: true } }, instalacja: { select: { urzadzenie: true, zapytanie: { select: { numer: true, imie: true, telefon: true, zanonimizowano: true } } } } } }),
    db().produkt.findMany({ orderBy: [{ kategoriaId: "asc" }, { model: "asc" }], select: { slug: true, model: true, producent: { select: { nazwa: true } }, interwalPrzegladuMies: true, interwalPrzegladuZrodlo: true, interwalPrzegladuStrona: true, demo: true } }),
  ]);
  const interwalProduktu = new Map(produkty.map((p) => [p.slug, p.interwalPrzegladuMies]));
  return (
    <>
      <TytulPanelu tytul="Przeglądy i serwis (15c)" opis="Zamontowane urządzenia, przypomnienia i zapytania serwisowe. Zapytanie serwisowe powstaje dopiero po potwierdzeniu klienta." akcje={u.wlaczony ? <Odznaka rodzaj="ok">przypomnienia włączone</Odznaka> : <Odznaka>moduł wyłączony</Odznaka>} />

      <Sekcja tytul="Ustawienia przypomnień" opis="Puste pole = funkcja wyłączona. Interwał domyślny działa tylko dla urządzeń bez interwału w DTR producenta.">
        <FormularzAkcji akcja={akcjaUstawieniaPrzegladow} przycisk="Zapisz" className="karta grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <div><label className="etykieta" htmlFor="interwal">Interwał, gdy brak w DTR (mies.)</label><input id="interwal" name="interwal" type="number" min={1} max={120} className="pole" defaultValue={u.interwalDomyslnyMies ?? ""} placeholder="brak przypomnień" /></div>
          <div><label className="etykieta" htmlFor="dniPrzed">Pierwsze przypomnienie (dni przed)</label><input id="dniPrzed" name="dniPrzed" type="number" min={0} max={365} className="pole" defaultValue={u.dniPrzed ?? ""} placeholder="wyłączone" /></div>
          <div><label className="etykieta" htmlFor="ponowienie">Ponowienie co (dni)</label><input id="ponowienie" name="ponowienie" type="number" min={1} max={365} className="pole" defaultValue={u.ponowienieDni ?? ""} placeholder="bez ponowień" /></div>
          <div><label className="etykieta" htmlFor="maks">Najwięcej przypomnień</label><input id="maks" name="maks" type="number" min={1} max={10} className="pole" defaultValue={u.maksPrzypomnien ?? ""} placeholder="1" /></div>
          <p className="text-xs text-pomocniczy sm:col-span-2 lg:col-span-4">Kanał: e-mail (nadawca-atrapa do czasu wyboru dostawcy). Bez potwierdzenia klienta nie dzwonimy. Przypomnienia tylko przy zgodzie „przypomnienia o przeglądach”. {zmiana ? `Ostatnia zmiana: ${zmiana.zatwierdzil}.` : ""}</p>
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul={`Zapytania serwisowe (${serwis.length})`}>
        <ListaSerwisu lista={serwis.map((s) => ({ ...s, firma: s.instalator.nazwa }))} akcja={(id) => akcjaSerwisNadzor.bind(null, id)} />
      </Sekcja>

      <Sekcja tytul={`Zamontowane urządzenia (${instalacje.length})`}>
        <Tabela naglowki={["Zapytanie", "Urządzenie", "Instalator", "Montaż", "Kolejny przegląd", "Przypomnienia"]}>
          {instalacje.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak zapisanych montaży.</td></tr>}
          {instalacje.map((i) => {
            const t = terminPrzegladu(i.dataMontazu, i.ostatniPrzeglad, interwalPrzegladu(i.produktSlug ? interwalProduktu.get(i.produktSlug) : null, u));
            return (
              <tr key={i.id}>
                <td className="px-4 py-3 font-semibold">{i.zapytanie.numer}</td>
                <td className="px-4 py-3">{i.urzadzenie}{i.demo && <> <Odznaka rodzaj="demo">demo</Odznaka></>}</td>
                <td className="px-4 py-3">{i.instalator.nazwa}</td>
                <td className="px-4 py-3 whitespace-nowrap">{data(i.dataMontazu)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{t ? data(t) : <DoWeryfikacji />}</td>
                <td className="px-4 py-3">{i.przypomnieniaWylaczone ? "wyłączone przez klienta" : `wysłano: ${i._count.przypomnienia}`}</td>
              </tr>
            );
          })}
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Interwał przeglądu z DTR producenta" opis="Wartość tylko z dokumentu producenta (DTR / warunki gwarancji) z adresem dokumentu. Puste pole = brak danych.">
        <FormularzAkcji akcja={akcjaInterwalProduktu} przycisk="Zapisz interwał" className="karta grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <div><label className="etykieta" htmlFor="slug">Produkt</label>
            <select id="slug" name="slug" className="pole" required defaultValue="">
              <option value="" disabled>Wybierz…</option>
              {produkty.map((p) => <option key={p.slug} value={p.slug}>{p.producent.nazwa} {p.model}{p.interwalPrzegladuMies ? ` (${p.interwalPrzegladuMies} mies.)` : ""}{p.demo ? " [demo]" : ""}</option>)}
            </select></div>
          <div><label className="etykieta" htmlFor="mies">Interwał (mies.)</label><input id="mies" name="mies" type="number" min={1} max={120} className="pole" placeholder="puste = brak danych" /></div>
          <div><label className="etykieta" htmlFor="zrodlo">Adres dokumentu (DTR)</label><input id="zrodlo" name="zrodlo" type="url" className="pole" maxLength={500} /></div>
          <div><label className="etykieta" htmlFor="strona">Strona dokumentu</label><input id="strona" name="strona" type="number" min={1} className="pole" /></div>
        </FormularzAkcji>
        {produkty.some((p) => p.interwalPrzegladuMies) && (
          <ul className="mt-3 space-y-1 text-sm">
            {produkty.filter((p) => p.interwalPrzegladuMies).map((p) => <li key={p.slug}>{p.producent.nazwa} {p.model}: co {p.interwalPrzegladuMies} mies. – <a className="link" href={p.interwalPrzegladuZrodlo ?? "#"} rel="noopener noreferrer" target="_blank">źródło</a>{p.interwalPrzegladuStrona ? `, s. ${p.interwalPrzegladuStrona}` : ""}</li>)}
          </ul>
        )}
      </Sekcja>
    </>
  );
}
