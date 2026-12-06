"use client";

import { useActionState } from "react";
import { akcjaLogowania } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzLogowania({ konta }: { konta: { email: string; imie: string }[] }) {
  const [stan, akcja, trwa] = useActionState(akcjaLogowania, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={stan} className="space-y-4">
      <div><label htmlFor="email" className="etykieta">E-mail</label><input id="email" name="email" type="email" className="pole" autoComplete="username" required /></div>
      <div><label htmlFor="haslo" className="etykieta">Hasło</label><input id="haslo" name="haslo" type="password" className="pole" autoComplete="current-password" required /></div>
      {stan?.blad && <p className="text-sm font-semibold text-red-700" role="alert">{stan.blad}</p>}
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Logowanie…" : "Zaloguj się"}</button>
      {konta.length > 0 && (
        <div className="rounded-2xl border border-dashed border-popiol p-4 text-sm">
          <p className="font-semibold">Konta demo (hasło: demo)</p>
          <ul className="mt-2 space-y-1 text-pomocniczy">{konta.map((k) => <li key={k.email}><code>{k.email}</code> – {k.imie}</li>)}</ul>
        </div>
      )}
    </FormularzBezResetu>
  );
}
