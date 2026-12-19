import Link from "next/link";
import { db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { ETYKIETY_IMPORTU } from "@/components/panel/ceny/etykiety";
import { dodajHurtownie } from "./akcje";

export async function CenyZBazy() {
  const [hurtownie, importy, bezIdentyfikatorow] = await Promise.all([
    db().hurtownia.findMany({ orderBy: { nazwa: "asc" }, include: { _count: { select: { profile: true, importy: true, ceny: true } } } }),
    db().importCennika.findMany({ orderBy: { utworzono: "desc" }, take: 15, include: { hurtownia: { select: { nazwa: true } } } }),
    db().produkt.count({ where: { ean: null, kodProducenta: null } }),
  ]);
  return (
    <>
      <TytulPanelu tytul="Ceny i import" opis="Cenniki hurtowni (import CSV), historia cen, marże i zamówienia do hurtowni." akcje={
        <div className="flex flex-wrap gap-2"><Link href="/panel/ceny/marze" className="przycisk-drugi">Marże i VAT</Link><Link href="/panel/zamowienia" className="przycisk-drugi">Zamówienia do hurtowni</Link></div>
      } />
      <p className="rounded-xl border border-ramka bg-white px-4 py-3 text-sm text-pomocniczy">
        Kolejność cen (sekcja 6): cennik hurtowni + reguła marży + stawka VAT → gdy brak cennika hurtowni: cena z panelu (średnia rynkowa + 5%, w górę do 10 zł) →
        w przeciwnym razie „wycena po kontakcie”. Import zapisuje nowe wiersze historii – nic nie jest nadpisywane.
      </p>
      {bezIdentyfikatorow > 0 && (
        <p className="mt-3 text-sm text-amber-800">{bezIdentyfikatorow} produktów nie ma EAN ani kodu producenta – wiersze cenników nie dopasują się do nich automatycznie (uzupełnij na karcie produktu albo dopasuj ręcznie w podglądzie importu).</p>
      )}

      <Sekcja tytul="Hurtownie">
        {hurtownie.length === 0 ? <p className="text-sm text-pomocniczy">Brak hurtowni. Dodaj pierwszą poniżej.</p> : (
          <Tabela naglowki={["Hurtownia", "Profile", "Importy", "Ceny w historii", "Status"]}>
            {hurtownie.map((h) => (
              <tr key={h.id}>
                <td className="px-4 py-3"><Link className="link font-semibold" href={`/panel/ceny/hurtownie/${h.id}`}>{h.nazwa}</Link> {h.demo && <Demo />}</td>
                <td className="px-4 py-3">{h._count.profile}</td>
                <td className="px-4 py-3">{h._count.importy}</td>
                <td className="px-4 py-3">{h._count.ceny}</td>
                <td className="px-4 py-3">{h.aktywna ? <Odznaka rodzaj="neutralna">aktywna</Odznaka> : <Odznaka rodzaj="weryfikacja">nieaktywna</Odznaka>}</td>
              </tr>
            ))}
          </Tabela>
        )}
        <div className="karta mt-4 p-5">
          <h3 className="font-semibold">Dodaj hurtownię</h3>
          <FormularzAkcji akcja={dodajHurtownie} przycisk="Dodaj hurtownię" className="mt-3 space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <div><label className="etykieta" htmlFor="h-nazwa">Nazwa</label><input id="h-nazwa" name="nazwa" className="pole" required maxLength={80} /></div>
              <div><label className="etykieta" htmlFor="h-email">E-mail zamówień (opcjonalnie)</label><input id="h-email" name="email" type="email" className="pole" /></div>
              <div><label className="etykieta" htmlFor="h-notatka">Notatka</label><input id="h-notatka" name="notatka" className="pole" maxLength={500} /></div>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="demo" /> Hurtownia pokazowa (dane oznaczone „demo”)</label>
          </FormularzAkcji>
        </div>
      </Sekcja>

      <Sekcja tytul="Ostatnie importy">
        {importy.length === 0 ? <p className="text-sm text-pomocniczy">Nie wczytano jeszcze żadnego cennika.</p> : (
          <Tabela naglowki={["Kiedy", "Hurtownia", "Plik", "Dopasowane", "Nowe", "Błędy", "Status"]}>
            {importy.map((i) => (
              <tr key={i.id}>
                <td className="px-4 py-3"><Link className="link" href={`/panel/ceny/importy/${i.id}`}>{dataGodzina(i.utworzono)}</Link></td>
                <td className="px-4 py-3">{i.hurtownia.nazwa} {i.demo && <Demo />}</td>
                <td className="px-4 py-3">{i.plikNazwa}</td>
                <td className="px-4 py-3">{i.dopasowane}</td>
                <td className="px-4 py-3">{i.nowe}</td>
                <td className="px-4 py-3">{i.bledy}</td>
                <td className="px-4 py-3">{ETYKIETY_IMPORTU[i.status]}</td>
              </tr>
            ))}
          </Tabela>
        )}
      </Sekcja>
    </>
  );
}
