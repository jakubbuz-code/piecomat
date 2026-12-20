"use client";

import { useActionState } from "react";
import { akcjaPotwierdz } from "./akcje";

export function FormularzPotwierdzenia({ token, odpowiedzi }: { token: string; odpowiedzi: [string, string][] }) {
  const [s, akcja, trwa] = useActionState(akcjaPotwierdz.bind(null, token), undefined);
  if (s?.ok) return <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">{s.ok}</p>;
  return (
    <form action={akcja} className="space-y-3">
      <div className="grid gap-3">
        {odpowiedzi.map(([k, e], i) => (
          <button key={k} name="odp" value={k} className={`${i === 0 ? "przycisk" : "przycisk-drugi"} w-full text-base`} disabled={trwa}>{e}</button>
        ))}
      </div>
      {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
    </form>
  );
}
