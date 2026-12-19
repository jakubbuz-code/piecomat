"use client";

import { useActionState } from "react";
import { akcjaKodu } from "../akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzKodu() {
  const [stan, akcja, trwa] = useActionState(akcjaKodu, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={stan} className="space-y-4">
      <label htmlFor="kod" className="etykieta">Kod</label>
      <input id="kod" name="kod" className="pole text-center text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required autoFocus />
      {stan?.blad && <p className="text-sm font-semibold text-red-700" role="alert">{stan.blad}</p>}
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Sprawdzam…" : "Zaloguj się"}</button>
    </FormularzBezResetu>
  );
}
