"use client";

import { useActionState } from "react";
import { rozpatrz } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function Decyzja({ id }: { id: string }) {
  const [s, akcja, trwa] = useActionState(rozpatrz.bind(null, id), undefined);
  if (s?.ok) return <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p>;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <label className="etykieta" htmlFor={`uz-${id}`}>Uzasadnienie (widzi je instalator)</label>
      <textarea id={`uz-${id}`} name="uzasadnienie" className="pole min-h-20" maxLength={1000} required />
      <div className="flex flex-wrap gap-2">
        <button name="decyzja" value="UZNANE" className="przycisk" disabled={trwa}>Uznaj</button>
        <button name="decyzja" value="ODRZUCONE" className="przycisk-drugi" disabled={trwa}>Nie uznawaj</button>
      </div>
      {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
    </FormularzBezResetu>
  );
}
