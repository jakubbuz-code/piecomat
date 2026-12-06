"use client";

import { useActionState } from "react";
import { potwierdz2fa } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function Formularz2fa({ token }: { token: string }) {
  const [stan, akcja, trwa] = useActionState(potwierdz2fa, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={stan} className="space-y-3">
      <input type="hidden" name="t" value={token} />
      <label htmlFor="kod" className="etykieta">Kod z aplikacji</label>
      <input id="kod" name="kod" className="pole text-center text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required />
      {stan?.blad && <p className="text-sm font-semibold text-red-700" role="alert">{stan.blad}</p>}
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Sprawdzam…" : "Włącz 2FA"}</button>
    </FormularzBezResetu>
  );
}
