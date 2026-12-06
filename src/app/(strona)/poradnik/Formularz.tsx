"use client";

import { useActionState } from "react";
import { Zgoda } from "@/components/formularze/Zgoda";
import { pobierzPoradnik } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzPoradnika({ zgodaMarketing }: { zgodaMarketing: { wersja: number; tresc: string | null } }) {
  const [stan, akcja, trwa] = useActionState(pobierzPoradnik, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={stan} className="karta space-y-4 p-5 md:p-6" noValidate>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="strona">Strona (nie wypełniaj)</label>
        <input id="strona" name="strona" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="email" className="etykieta">Adres e-mail</label>
        <input id="email" name="email" type="email" className="pole" autoComplete="email" defaultValue={stan?.email ?? ""} required aria-describedby={stan?.blad ? "e-email" : undefined} />
        {stan?.blad && <p id="e-email" className="mt-1 text-sm font-semibold text-red-700" role="alert">{stan.blad}</p>}
      </div>
      <input type="hidden" name="wersja_marketing_email" value={zgodaMarketing.wersja} />
      <Zgoda nazwa="zgodaMarketing">{zgodaMarketing.tresc} Poradnik dostaniesz także bez tej zgody.</Zgoda>
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Wysyłanie…" : "Wyślij mi poradnik"}</button>
      {stan?.ok && <p className="rounded-2xl border border-dotacja/25 bg-dotacja/5 px-4 py-3 text-sm text-dotacja" role="status">{stan.komunikat}</p>}
      <p className="text-xs text-pomocniczy">Administratorem danych jest Piecomat. Szczegóły w polityce prywatności.</p>
    </FormularzBezResetu>
  );
}
