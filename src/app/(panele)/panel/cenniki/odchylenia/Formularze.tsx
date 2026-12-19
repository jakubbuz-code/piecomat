"use client";

import { useActionState } from "react";
import { Komunikat } from "@/components/panel/cenniki/FormularzStawek";
import { oznaczDoWyjasnienia, zapiszProgOdchylenia } from "../akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzProgu({ prog }: { prog: number | null }) {
  const [s, akcja, trwa] = useActionState(zapiszProgOdchylenia, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="karta flex flex-wrap items-end gap-3 p-5">
      <div>
        <label className="etykieta" htmlFor="prog">Próg odchylenia (%)</label>
        <input id="prog" name="prog" inputMode="decimal" defaultValue={prog == null ? "" : String(prog).replace(".", ",")} placeholder="nie ustawiono" className="pole w-40" />
      </div>
      <button className="przycisk" disabled={trwa}>Zapisz próg</button>
      <Komunikat s={s} />
      <p className="w-full text-xs text-pomocniczy">Stawka instalatora jest pokazywana, gdy różni się od stawki regionalnej o więcej niż próg (w górę lub w dół). Puste pole wyłącza porównanie.</p>
    </FormularzBezResetu>
  );
}

export function DoWyjasnienia({ id, zaznaczone, notatka }: { id: string; zaznaczone: boolean; notatka: string | null }) {
  const [s, akcja, trwa] = useActionState(oznaczDoWyjasnienia.bind(null, id), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="doWyjasnienia" defaultChecked={zaznaczone} className="h-4 w-4 accent-[var(--color-zar)]" /> do wyjaśnienia</label>
      <label className="sr-only" htmlFor={`n-${id}`}>Notatka nadzoru</label>
      <input id={`n-${id}`} name="notatka" defaultValue={notatka ?? ""} maxLength={500} placeholder="notatka (opcjonalnie)" className="pole !min-h-9 w-56 py-1 text-sm" />
      <div className="flex items-center gap-2"><button className="link text-sm" disabled={trwa}>Zapisz</button><Komunikat s={s} /></div>
    </FormularzBezResetu>
  );
}
