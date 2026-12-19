"use client";

import { useActionState } from "react";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export type StanAkcji = { ok?: string; blad?: string } | undefined;

/** Formularz z akcją serwera i komunikatem wyniku. Pola przekazywane jako dzieci. */
export function FormularzAkcji({ akcja, przycisk, children, className = "space-y-3", drugi = false }: {
  akcja: (s: StanAkcji, f: FormData) => Promise<StanAkcji>;
  przycisk: string;
  children?: React.ReactNode;
  className?: string;
  drugi?: boolean;
}) {
  const [s, wykonaj, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wykonaj} stan={s} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className={drugi ? "przycisk-drugi" : "przycisk"} disabled={trwa}>{trwa ? "Chwilę…" : przycisk}</button>
        {s?.ok && <p role="status" className="text-sm font-semibold text-emerald-800">{s.ok}</p>}
        {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
      </div>
    </FormularzBezResetu>
  );
}
