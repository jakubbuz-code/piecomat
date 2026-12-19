"use client";

import { useActionState } from "react";
import { uruchomTeraz, zapiszUstawienia, type Stan } from "./akcje";
import type { UstawieniaSystemu } from "@/lib/system/ustawienia";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const Kom = ({ s }: { s: Stan }) => s?.blad ? <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p> : s?.ok ? <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

function Pole({ id, et, v, jedn, pusty, min = 1 }: { id: keyof UstawieniaSystemu; et: string; v: number | null; jedn: string; pusty?: string; min?: number }) {
  return (
    <div>
      <label className="etykieta" htmlFor={id}>{et} ({jedn})</label>
      <input id={id} name={id} type="number" min={min} className="pole" defaultValue={v ?? ""} placeholder={pusty} required={!pusty} />
    </div>
  );
}

export function UstawieniaKontroli({ u, zatwierdzil }: { u: UstawieniaSystemu; zatwierdzil: string | null }) {
  const [s, akcja, trwa] = useActionState(zapiszUstawienia, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="karta space-y-4 p-5">
      <fieldset className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
        <legend className="mb-2 font-semibold">Zadania kontrolne</legend>
        <Pole id="linkiCoIleDni" et="Linki producentów: sprawdzaj co" v={u.linkiCoIleDni} jedn="dni" pusty="wyłączone" />
        <Pole id="linkiLimitCzasuSek" et="Limit czasu sprawdzenia linku" v={u.linkiLimitCzasuSek} jedn="s" min={2} />
        <Pole id="linkiNaPrzebieg" et="Linków na przebieg (co godzinę)" v={u.linkiNaPrzebieg} jedn="szt." />
        <Pole id="cenyMaksWiekDni" et="Cena do weryfikacji, gdy starsza niż" v={u.cenyMaksWiekDni} jedn="dni" pusty="nie sprawdzaj" />
        <Pole id="zumCoIleDni" et="Lista ZUM: porównuj co" v={u.zumCoIleDni} jedn="dni" />
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="zumWlaczone" defaultChecked={u.zumWlaczone} /> Porównanie z listą ZUM (wymaga źródła)</label>
      </fieldset>
      <fieldset className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
        <legend className="mb-2 font-semibold">Alerty</legend>
        <div>
          <label className="etykieta" htmlFor="alertEmail">E-mail alertów</label>
          <input id="alertEmail" name="alertEmail" type="email" className="pole" defaultValue={u.alertEmail} placeholder="pusty = EMAIL_AWARYJNY" />
        </div>
        <Pole id="kopiaMaksWiekGodz" et="Kopia bazy starsza niż" v={u.kopiaMaksWiekGodz} jedn="h" />
        <Pole id="testOdtworzeniaMaksWiekDni" et="Test odtworzenia starszy niż" v={u.testOdtworzeniaMaksWiekDni} jedn="dni" />
        <Pole id="kolejkaMaksWiekMin" et="Wysyłka czeka w kolejce dłużej niż" v={u.kolejkaMaksWiekMin} jedn="min" />
        <Pole id="alertPonowienieGodz" et="Ponów trwający alert po" v={u.alertPonowienieGodz} jedn="h" />
      </fieldset>
      <p className="text-xs text-pomocniczy">
        Kontrole niczego nie zmieniają w kartach produktów – wyniki trafiają na listę „Do weryfikacji”. Puste pole przy kontroli = kontrola wyłączona.
        {zatwierdzil ? ` Ostatnio zmienił: ${zatwierdzil}.` : " Wartości domyślne."}
      </p>
      <button className="przycisk" disabled={trwa}>Zapisz ustawienia</button>
      <Kom s={s} />
    </FormularzBezResetu>
  );
}

export function UruchomKontrole() {
  const [s, akcja, trwa] = useActionState(uruchomTeraz, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <button className="przycisk-drugi" disabled={trwa}>{trwa ? "Sprawdzam… (może potrwać do kilku minut)" : "Uruchom kontrole teraz"}</button>
      <Kom s={s} />
    </FormularzBezResetu>
  );
}
