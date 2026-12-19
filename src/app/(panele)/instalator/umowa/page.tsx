import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { Odznaka } from "@/components/ui/Odznaka";
import { pobierzSesje } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { stanUmowy } from "@/lib/zgody/umowa";
import { zaakceptujUmowe } from "./akcje";

export default async function Umowa() {
  const sesja = await pobierzSesje();
  if (!sesja?.instalatorId || !sesja.uid) return <><TytulPanelu tytul="Umowa z Piecomatem" /><p className="mt-4 text-pomocniczy">Konto pokazowe – umowę akceptuje konto firmy.</p></>;
  const st = await stanUmowy(sesja.instalatorId);
  return (
    <>
      <TytulPanelu tytul="Umowa z Piecomatem" opis="Warunki współpracy przy przekazywaniu zapytań. Każda nowa wersja wymaga ponownej akceptacji." />
      {!st.aktualna ? (
        <p className="karta mt-4 p-5 text-pomocniczy">Umowa jest w przygotowaniu. Poinformujemy Cię e-mailem, gdy będzie do akceptacji.</p>
      ) : (
        <section className="karta mt-4 p-5">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg">{st.aktualna.tytul}</h2><Odznaka>wersja {st.aktualna.wersja}</Odznaka>{st.zaakceptowana ? <Odznaka rodzaj="ok">zaakceptowana</Odznaka> : <Odznaka rodzaj="weryfikacja">czeka na akceptację</Odznaka>}</div>
          <p className="mt-1 text-xs text-pomocniczy">Obowiązuje od {dataGodzina(st.aktualna.obowiazujeOd)}</p>
          <div className="mt-4 max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-xl bg-biel p-4 text-sm" tabIndex={0} aria-label="Treść umowy">{st.aktualna.tresc}</div>
          {!st.zaakceptowana && (
            <FormularzAkcji akcja={zaakceptujUmowe} przycisk="Akceptuję umowę" className="mt-4 space-y-3">
              <input type="hidden" name="trescId" value={st.aktualna.id} />
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="akceptuje" value="tak" className="mt-0.5 h-5 w-5" required /> Przeczytałem(-am) umowę w wersji {st.aktualna.wersja} i akceptuję ją w imieniu firmy.</label>
            </FormularzAkcji>
          )}
        </section>
      )}
      {st.akceptacje.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg">Historia akceptacji</h2>
          <Tabela naglowki={["Wersja", "Kiedy", "Konto", "IP"]}>
            {st.akceptacje.map((a) => <tr key={`${a.wersja}-${a.kiedy.toISOString()}`}><td className="px-4 py-3">v{a.wersja}</td><td className="px-4 py-3">{dataGodzina(a.kiedy)}</td><td className="px-4 py-3">{a.uzytkownik ?? "—"}</td><td className="px-4 py-3">{a.ip ?? "—"}</td></tr>)}
          </Tabela>
        </section>
      )}
    </>
  );
}
