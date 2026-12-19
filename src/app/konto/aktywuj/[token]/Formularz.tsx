"use client";

import { useActionState } from "react";
import { akcjaAktywacji } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzAktywacji({ token, email }: { token: string; email: string }) {
  const [stan, akcja, trwa] = useActionState(akcjaAktywacji.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={stan} className="space-y-4">
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <div><label htmlFor="haslo" className="etykieta">Nowe hasło</label><input id="haslo" name="haslo" type="password" className="pole" autoComplete="new-password" minLength={12} required /></div>
      <div><label htmlFor="haslo2" className="etykieta">Powtórz hasło</label><input id="haslo2" name="haslo2" type="password" className="pole" autoComplete="new-password" minLength={12} required /></div>
      <p className="text-xs text-pomocniczy">Co najmniej 12 znaków, nie same cyfry, bez nazwy z adresu e-mail.</p>
      {stan?.blad && <p className="text-sm font-semibold text-red-700" role="alert">{stan.blad}</p>}
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Zapisywanie…" : "Ustaw hasło"}</button>
    </FormularzBezResetu>
  );
}
