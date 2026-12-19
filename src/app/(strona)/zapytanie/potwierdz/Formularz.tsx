"use client";

import { useActionState } from "react";
import { potwierdzKod, wyslijPonownie } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzKodu({ numer }: { numer: string }) {
  const [s, potwierdz, trwa] = useActionState(potwierdzKod.bind(null, numer), undefined);
  const [s2, ponow, ponawia] = useActionState(wyslijPonownie.bind(null, numer), undefined);
  return (
    <div className="space-y-4">
      <FormularzBezResetu action={potwierdz} stan={s} className="space-y-3">
        <label htmlFor="kod" className="etykieta">Kod z SMS-a</label>
        <input id="kod" name="kod" className="pole text-center text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus />
        {s?.blad && <p className="text-sm font-semibold text-red-700" role="alert">{s.blad}</p>}
        <button className="przycisk w-full" disabled={trwa}>{trwa ? "Sprawdzam…" : "Potwierdź zapytanie"}</button>
      </FormularzBezResetu>
      <FormularzBezResetu action={ponow} stan={s2}>
        <button className="link text-sm" disabled={ponawia}>Nie dostałem kodu – wyślij ponownie</button>
        {(s2?.info || s2?.blad) && <p className="mt-1 text-sm text-pomocniczy" role="status">{s2.info ?? s2.blad}</p>}
      </FormularzBezResetu>
    </div>
  );
}
