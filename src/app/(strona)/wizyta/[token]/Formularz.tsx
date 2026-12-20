"use client";

import { useActionState } from "react";
import { akcjaWizyta } from "./akcje";

export function FormularzWizyty({ token }: { token: string }) {
  const [s, akcja, trwa] = useActionState(akcjaWizyta.bind(null, token), undefined);
  if (s?.ok) return <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">{s.ok}</p>;
  return (
    <form action={akcja} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <button name="odp" value="tak" className="przycisk w-full text-base" disabled={trwa}>Tak, instalator był</button>
        <button name="odp" value="nie" className="przycisk-drugi w-full text-base" disabled={trwa}>Nie, nie było wizyty</button>
      </div>
      {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
    </form>
  );
}
