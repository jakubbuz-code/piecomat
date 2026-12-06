"use client";

import { useActionState } from "react";
import { zapiszCzasReakcji } from "./akcje";
import type { UstawieniaCzasuReakcji } from "@/lib/czasReakcji/termin";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const DNI = ["pn", "wt", "śr", "cz", "pt", "sb", "nd"];
const hh = (g: number) => `${String(g).padStart(2, "0")}:00`;

export function FormularzCzasu({ ustawienia, zatwierdzil }: { ustawienia: UstawieniaCzasuReakcji; zatwierdzil: string | null }) {
  const [s, akcja, trwa] = useActionState(zapiszCzasReakcji, undefined);
  const u = s?.wartosci ?? ustawienia;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="karta space-y-4 p-5" key={JSON.stringify(u)}>
      <label className="flex items-center gap-3 font-semibold">
        <input type="checkbox" name="wlaczony" defaultChecked={u.wlaczony} className="h-5 w-5" /> Przekazuj zapytanie dalej po upływie limitu
      </label>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        <div><label className="etykieta" htmlFor="limitRoboczyH">Limit w godzinach pracy (h)</label>
          <input id="limitRoboczyH" name="limitRoboczyH" type="number" step="0.25" min="0.25" className="pole" defaultValue={u.limitRoboczyMin / 60} required /></div>
        <div><label className="etykieta" htmlFor="limitWolnyH">Limit w dni wolne (h)</label>
          <input id="limitWolnyH" name="limitWolnyH" type="number" step="0.25" min="0.25" className="pole" defaultValue={u.limitWolnyMin != null ? u.limitWolnyMin / 60 : ""} placeholder="czeka na dzień roboczy" /></div>
        <div><label className="etykieta" htmlFor="godzinaOd">Godziny pracy od</label>
          <input id="godzinaOd" name="godzinaOd" type="time" step="3600" className="pole" defaultValue={hh(u.godzinaOd)} required /></div>
        <div><label className="etykieta" htmlFor="godzinaDo">do</label>
          <input id="godzinaDo" name="godzinaDo" type="time" step="3600" className="pole" defaultValue={hh(u.godzinaDo === 24 ? 0 : u.godzinaDo)} required /></div>
      </div>
      <fieldset>
        <legend className="etykieta">Dni robocze (święta ustawowe są pomijane automatycznie)</legend>
        <div className="flex flex-wrap gap-3">
          {DNI.map((d, i) => (
            <label key={d} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="dni" value={i + 1} defaultChecked={u.dniRobocze.includes(i + 1)} /> {d}</label>
          ))}
        </div>
      </fieldset>
      <div className="max-w-xs"><label className="etykieta" htmlFor="maksPrzekazan">Ile razy przekazać do kolejnej firmy</label>
        <input id="maksPrzekazan" name="maksPrzekazan" type="number" min="0" max="10" className="pole" defaultValue={u.maksPrzekazan} required />
        <p className="mt-1 text-xs text-pomocniczy">Potem zapytanie trafia do kolejki ręcznej nadzoru.</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="przycisk" disabled={trwa}>{trwa ? "Zapisuję…" : "Zapisz ustawienia"}</button>
        <span className="text-xs text-pomocniczy">{zatwierdzil ? `Ostatnio zmienił: ${zatwierdzil}` : "Wartości startowe (limit 2 h z przykładu w specyfikacji, godziny pracy jak call center, do potwierdzenia)."}</span>
      </div>
      {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
      {s?.ok && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p>}
    </FormularzBezResetu>
  );
}
