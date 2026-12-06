"use client";

import { useActionState } from "react";
import { akcjaNumerPosredniczacy, akcjaSymulujPolaczenie, akcjaZadzwon, type Stan } from "@/app/(panele)/instalator/zapytania/[id]/akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const Komunikat = ({ s }: { s: Stan }) =>
  s?.blad ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>
  : s?.ok ? <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

export function Zadzwon({ numer }: { numer: string }) {
  const [s, akcja, trwa] = useActionState(akcjaZadzwon.bind(null, numer), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s}>
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Łączę…" : "Zadzwoń przez centralkę"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function NumerPosredniczacy({ numer }: { numer: string }) {
  const [s, akcja, trwa] = useActionState(akcjaNumerPosredniczacy.bind(null, numer), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s}>
      <button className="przycisk-drugi w-full" disabled={trwa}>Przypisz numer pośredniczący</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function SymulacjaPolaczenia({ numer, polaczenieId }: { numer: string; polaczenieId: string }) {
  const [s, akcja, trwa] = useActionState(akcjaSymulujPolaczenie.bind(null, numer, polaczenieId), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-amber-50 p-2 text-xs">
      <span className="w-full font-semibold text-amber-900">Atrapa operatora – symuluj wynik:</span>
      <label className="sr-only" htmlFor={`wynik-${polaczenieId}`}>Wynik</label>
      <select id={`wynik-${polaczenieId}`} name="wynik" className="pole min-h-9 w-auto py-1 text-xs" defaultValue="odebrane">
        <option value="odebrane">odebrane</option><option value="nieodebrane">nieodebrane</option><option value="zajete">zajęte</option>
      </select>
      <label className="sr-only" htmlFor={`czas-${polaczenieId}`}>Czas rozmowy (s)</label>
      <input id={`czas-${polaczenieId}`} name="czas" inputMode="numeric" placeholder="czas (s)" className="pole min-h-9 w-24 py-1 text-xs" />
      <button className="przycisk-drugi min-h-9 px-3 text-xs" disabled={trwa}>Zapisz</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}
