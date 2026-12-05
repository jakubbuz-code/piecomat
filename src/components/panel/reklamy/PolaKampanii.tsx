import { kategorie } from "@/lib/demo/katalog";
import { wojewodztwa } from "@/lib/demo/regiony";
import { LISTA_SLOTOW } from "@/lib/reklamy/sloty";
import { doPola } from "@/lib/portfel/ustawienia";
import { dataPolska } from "@/lib/portfel/faktury";

export interface WartosciKampanii {
  nazwa?: string; reklamodawca?: string; reklamodawcaNip?: string | null; reklamodawcaAdres?: string | null; reklamodawcaEmail?: string | null;
  slot?: string; kategorie?: string[]; wojewodztwa?: string[]; od?: Date; do?: Date; tytul?: string; tekst?: string | null; link?: string;
  tekstAlternatywny?: string | null; limitWyswietlen?: number | null; cenaGrosze?: number | null;
}

/** Data kampanii w czasie polskim (granice dni kampanii liczone w strefie Europe/Warsaw). */
const dzien = (d?: Date) => (d ? dataPolska(d).iso : "");

/** Pola formularza kampanii (używane w FormularzAkcji). */
export function PolaKampanii({ w = {} }: { w?: WartosciKampanii }) {
  return (
    <div className="space-y-4">
      <fieldset className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <legend className="mb-2 font-semibold">Reklamodawca</legend>
        <div><label className="etykieta" htmlFor="reklamodawca">Nazwa reklamodawcy</label><input id="reklamodawca" name="reklamodawca" className="pole" required defaultValue={w.reklamodawca} /></div>
        <div><label className="etykieta" htmlFor="reklamodawcaNip">NIP (do faktury)</label><input id="reklamodawcaNip" name="reklamodawcaNip" className="pole" inputMode="numeric" defaultValue={w.reklamodawcaNip ?? ""} /></div>
        <div><label className="etykieta" htmlFor="reklamodawcaAdres">Adres</label><input id="reklamodawcaAdres" name="reklamodawcaAdres" className="pole" defaultValue={w.reklamodawcaAdres ?? ""} /></div>
        <div><label className="etykieta" htmlFor="reklamodawcaEmail">E-mail (raporty)</label><input id="reklamodawcaEmail" name="reklamodawcaEmail" type="email" className="pole" defaultValue={w.reklamodawcaEmail ?? ""} /></div>
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <legend className="mb-2 font-semibold">Kampania</legend>
        <div><label className="etykieta" htmlFor="nazwa">Nazwa kampanii</label><input id="nazwa" name="nazwa" className="pole" required defaultValue={w.nazwa} /></div>
        <div><label className="etykieta" htmlFor="slot">Slot</label>
          <select id="slot" name="slot" className="pole" required defaultValue={w.slot ?? ""}>
            <option value="" disabled>Wybierz…</option>
            {LISTA_SLOTOW.map((s) => <option key={s.id} value={s.id}>{s.nazwa} ({s.oznaczenie}, {s.szerokosc}×{s.wysokosc}){s.osadzony ? "" : " – jeszcze nieosadzony"}</option>)}
          </select></div>
        <div><label className="etykieta" htmlFor="od">Od</label><input id="od" name="od" type="date" className="pole" required defaultValue={dzien(w.od)} /></div>
        <div><label className="etykieta" htmlFor="do">Do</label><input id="do" name="do" type="date" className="pole" required defaultValue={dzien(w.do)} /></div>
        <div><label className="etykieta" htmlFor="limitWyswietlen">Limit wyświetleń (puste = bez limitu)</label><input id="limitWyswietlen" name="limitWyswietlen" inputMode="numeric" className="pole" aria-describedby="limitWyswietlen-opis" defaultValue={w.limitWyswietlen ?? ""} />
          <p id="limitWyswietlen-opis" className="mt-1 text-xs text-pomocniczy">Limit wyświetleń dotyczy wyświetleń zmierzonych po zgodzie na statystyki (cookies statystyczne). Osobom bez tej zgody reklama też się wyświetla, ale nie jest liczona – faktycznych wyświetleń będzie więcej.</p></div>
        <div><label className="etykieta" htmlFor="cena">Cena kampanii brutto (zł; puste = do ustalenia)</label><input id="cena" name="cena" inputMode="decimal" className="pole" placeholder="do ustalenia" defaultValue={doPola(w.cenaGrosze)} /></div>
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <legend className="mb-2 font-semibold">Treść</legend>
        <div><label className="etykieta" htmlFor="tytul">Tytuł (pod obrazem)</label><input id="tytul" name="tytul" className="pole" required maxLength={80} defaultValue={w.tytul} /></div>
        <div><label className="etykieta" htmlFor="link">Link docelowy (https://)</label><input id="link" name="link" type="url" className="pole" required defaultValue={w.link} /></div>
        <div><label className="etykieta" htmlFor="tekst">Tekst (opcjonalnie)</label><input id="tekst" name="tekst" className="pole" maxLength={240} defaultValue={w.tekst ?? ""} /></div>
        <div><label className="etykieta" htmlFor="tekstAlternatywny">Tekst alternatywny obrazu</label><input id="tekstAlternatywny" name="tekstAlternatywny" className="pole" maxLength={160} defaultValue={w.tekstAlternatywny ?? ""} /></div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 font-semibold">Targetowanie kontekstowe (puste = wszędzie)</legend>
        <p className="mb-2 text-xs text-pomocniczy">Tylko kontekst oglądanej strony – bez profilowania użytkowników.</p>
        <details className="mb-2"><summary className="cursor-pointer text-sm font-semibold">Kategorie ({w.kategorie?.length ?? 0})</summary>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">{kategorie.map((k) => <label key={k.slug} className="flex items-center gap-2 text-sm"><input type="checkbox" name="kategorie" value={k.slug} defaultChecked={w.kategorie?.includes(k.slug)} className="h-4 w-4" />{k.nazwa}</label>)}</div>
        </details>
        <details><summary className="cursor-pointer text-sm font-semibold">Województwa ({w.wojewodztwa?.length ?? 0})</summary>
          <div className="mt-2 grid gap-1 sm:grid-cols-3">{wojewodztwa.map((x) => <label key={x.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="wojewodztwa" value={x.nazwa} defaultChecked={w.wojewodztwa?.includes(x.nazwa)} className="h-4 w-4" />{x.nazwa}</label>)}</div>
        </details>
      </fieldset>
    </div>
  );
}
