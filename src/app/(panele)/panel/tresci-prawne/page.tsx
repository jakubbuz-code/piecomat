import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { RODZAJE_TRESCI, UMOWA_INSTALATORA, wybierzAktualna } from "@/lib/zgody/rodzaje";
import { opublikujTresc } from "./akcje";

export const dynamic = "force-dynamic";

export default async function TresciPrawne() {
  if (!bazaDostepna()) return <><TytulPanelu tytul="Treści zgód i umowa" /><KomunikatDemo /></>;
  const sesja = await pobierzSesje();
  const admin = sesja?.rola === "admin";
  const [wersje, akceptacje, instalatorzy] = await Promise.all([
    db().trescPrawna.findMany({ orderBy: [{ rodzaj: "asc" }, { wersja: "desc" }] }),
    db().akceptacjaUmowy.findMany({ orderBy: { kiedy: "desc" }, take: 100, include: { tresc: { select: { wersja: true } }, instalator: { select: { nazwa: true } } } }),
    db().instalator.count({ where: { statusKonta: "AKTYWNY" } }),
  ]);
  const teraz = new Date();
  return (
    <>
      <TytulPanelu tytul="Treści zgód i umowa instalatora" opis="Wersjonowane treści (sekcja 17). Nowa treść = nowa wersja; log zgód zapisuje wersję widzianą przez klienta. Publikuje tylko admin." />
      {!admin && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Podgląd. Nowe wersje publikuje administrator.</p>}
      {RODZAJE_TRESCI.map((r) => {
        const lista = wersje.filter((w) => w.rodzaj === r.rodzaj);
        const akt = wybierzAktualna(r.rodzaj, lista, teraz);
        return (
          <Sekcja key={r.rodzaj} tytul={r.tytul} opis={`Gdzie: ${r.gdzie}.`}>
            <div className="karta p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {akt?.tresc ? <Odznaka rodzaj="ok">obowiązuje wersja {akt.wersja}</Odznaka> : <DoWeryfikacji />}
                {akt?.zKodu && akt.tresc && <Odznaka rodzaj="weryfikacja">wersja startowa z kodu – szkic do weryfikacji prawnej</Odznaka>}
                {!akt?.tresc && <span className="text-amber-900">Brak treści – do wgrania przez admina.</span>}
              </div>
              {akt?.tresc && <p className="mt-3 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-biel p-3 text-sm">{akt.tresc}</p>}
              {lista.length > 0 && (
                <details className="mt-3"><summary className="link cursor-pointer text-sm">Historia wersji ({lista.length})</summary>
                  <ul className="mt-2 space-y-1 text-xs">{lista.map((w) => <li key={w.id}>v{w.wersja} · obowiązuje od {dataGodzina(w.obowiazujeOd)} · {w.autor ?? "—"} · {w.tytul}</li>)}</ul>
                </details>
              )}
              {admin && (
                <details className="mt-3"><summary className="link cursor-pointer text-sm">Opublikuj nową wersję</summary>
                  <FormularzAkcji akcja={opublikujTresc.bind(null, r.rodzaj)} przycisk="Opublikuj wersję" className="mt-3 grid gap-3" potwierdz="Opublikować nową wersję? Poprzednie zostają w historii.">
                    <div><label className="etykieta" htmlFor={`t-${r.rodzaj}`}>Tytuł</label><input id={`t-${r.rodzaj}`} name="tytul" className="pole" defaultValue={r.tytul} required /></div>
                    <div><label className="etykieta" htmlFor={`c-${r.rodzaj}`}>Treść</label><textarea id={`c-${r.rodzaj}`} name="tresc" className="pole py-2" rows={r.rodzaj === UMOWA_INSTALATORA ? 12 : 3} defaultValue={akt?.tresc ?? ""} /></div>
                    <div><label className="etykieta" htmlFor={`p-${r.rodzaj}`}>albo plik .txt / .md</label><input id={`p-${r.rodzaj}`} name="plik" type="file" accept=".txt,.md,text/plain,text/markdown" className="pole py-2" /></div>
                    <div><label className="etykieta" htmlFor={`d-${r.rodzaj}`}>Obowiązuje od (puste = od teraz)</label><input id={`d-${r.rodzaj}`} name="obowiazujeOd" type="date" className="pole" /></div>
                  </FormularzAkcji>
                </details>
              )}
            </div>
          </Sekcja>
        );
      })}
      <Sekcja tytul={`Log akceptacji umowy (${akceptacje.length})`} opis={`Aktywnych firm: ${instalatorzy}. Każda akceptacja: wersja, konto, data i IP.`}>
        <Tabela naglowki={["Firma", "Wersja", "Konto", "Kiedy", "IP"]}>
          {akceptacje.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-pomocniczy">Brak akceptacji.</td></tr>}
          {akceptacje.map((a) => <tr key={a.id}><td className="px-4 py-3">{a.instalator.nazwa}</td><td className="px-4 py-3">v{a.tresc.wersja}</td><td className="px-4 py-3">{a.uzytkownik ?? "—"}</td><td className="px-4 py-3">{dataGodzina(a.kiedy)}</td><td className="px-4 py-3">{a.ip ?? "—"}</td></tr>)}
        </Tabela>
      </Sekcja>
    </>
  );
}
