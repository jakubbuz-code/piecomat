"use client";

import { useActionState } from "react";
import { Komunikat, type StanCennika } from "@/components/panel/cenniki/FormularzStawek";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

type Akcja = (s: StanCennika, f: FormData) => Promise<StanCennika>;

/** Formularz z akcją serwera i komunikatem wyniku (ok / błąd). */
export function FormularzAkcji({ akcja, przycisk, drugi, children, className, potwierdz }: {
  akcja: Akcja; przycisk: string; drugi?: boolean; children?: React.ReactNode; className?: string; potwierdz?: string;
}) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wyslij} stan={s} className={className ?? "space-y-3"} onSubmit={potwierdz ? (e) => { if (!confirm(potwierdz)) e.preventDefault(); } : undefined}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={trwa} className={drugi ? "przycisk-drugi" : "przycisk"}>{trwa ? "Zapisywanie…" : przycisk}</button>
        <Komunikat s={s} />
      </div>
    </FormularzBezResetu>
  );
}
