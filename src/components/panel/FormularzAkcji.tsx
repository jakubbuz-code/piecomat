"use client";

import { useActionState } from "react";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

type Stan = { ok?: string; blad?: string } | undefined;

/**
 * Ogólny formularz akcji serwera z komunikatem (pola przekazane jako dzieci, akcja związana w komponencie serwera przez bind).
 * `potwierdz` – pytanie przed wysłaniem (np. nieodwracalne działania).
 */
export function FormularzAkcji({ akcja, przycisk, children, drugi, potwierdz, className = "space-y-3" }: {
  akcja: (s: Stan, f: FormData) => Promise<Stan>; przycisk: string; children?: React.ReactNode; drugi?: boolean; potwierdz?: string; className?: string;
}) {
  const [s, wykonaj, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wykonaj} stan={s} className={className} onSubmit={potwierdz ? (e) => { if (!confirm(potwierdz)) e.preventDefault(); } : undefined}>
      {children}
      <button className={drugi ? "przycisk-drugi" : "przycisk"} disabled={trwa}>{trwa ? "Zapisuję…" : przycisk}</button>
      {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
      {s?.ok && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p>}
    </FormularzBezResetu>
  );
}
