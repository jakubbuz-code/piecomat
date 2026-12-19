"use client";

import { useActionState } from "react";
import { dodajPrzydzial, przydzielZapytanie, usunPrzydzial, zmienKolejnosc, type Stan } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

type Opcja = { id: string; nazwa: string };
const Kom = ({ s }: { s: Stan }) => s?.blad ? <span role="alert" className="text-xs font-semibold text-red-700">{s.blad}</span> : s?.ok ? <span role="status" className="text-xs text-emerald-700">{s.ok}</span> : null;

export function DodajPrzydzial({ firmy, wojewodztwa }: { firmy: Opcja[]; wojewodztwa: Opcja[] }) {
  const [s, akcja, trwa] = useActionState(dodajPrzydzial, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="karta grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_110px_auto] lg:items-end [&>*]:min-w-0">
      <div><label className="etykieta" htmlFor="instalatorId">Firma</label>
        <select id="instalatorId" name="instalatorId" className="pole" required defaultValue=""><option value="" disabled>Wybierz…</option>{firmy.map((f) => <option key={f.id} value={f.id}>{f.nazwa}</option>)}</select></div>
      <div><label className="etykieta" htmlFor="wojewodztwoId">Województwo</label>
        <select id="wojewodztwoId" name="wojewodztwoId" className="pole" required defaultValue=""><option value="" disabled>Wybierz…</option>{wojewodztwa.map((w) => <option key={w.id} value={w.id}>{w.nazwa}</option>)}</select></div>
      <div><label className="etykieta" htmlFor="powiat">Powiat (opcjonalnie)</label>
        <input id="powiat" name="powiat" className="pole" placeholder="całe województwo" maxLength={60} /></div>
      <div><label className="etykieta" htmlFor="kolejnosc">Kolejność</label>
        <input id="kolejnosc" name="kolejnosc" type="number" min={1} max={99} defaultValue={1} className="pole" required /></div>
      <div className="flex flex-col gap-1"><button className="przycisk" disabled={trwa}>Dodaj</button><Kom s={s} /></div>
    </FormularzBezResetu>
  );
}

export function Kolejnosc({ id, wartosc }: { id: string; wartosc: number }) {
  const [s, akcja, trwa] = useActionState(zmienKolejnosc.bind(null, id), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="flex items-center gap-2">
      <label className="sr-only" htmlFor={`k-${id}`}>Kolejność</label>
      <input id={`k-${id}`} name="kolejnosc" type="number" min={1} max={99} defaultValue={wartosc} className="pole min-h-9 w-20 py-1" />
      <button className="link text-sm" disabled={trwa}>Zapisz</button><Kom s={s} />
    </FormularzBezResetu>
  );
}

export function Usun({ id }: { id: string }) {
  const [s, akcja, trwa] = useActionState(usunPrzydzial.bind(null, id), undefined);
  return <FormularzBezResetu action={akcja} stan={s}><button className="text-sm font-semibold text-red-700 hover:underline" disabled={trwa}>Usuń</button> <Kom s={s} /></FormularzBezResetu>;
}

export function PrzydzielRecznie({ numer, firmy, sugerowane }: { numer: string; firmy: Opcja[]; sugerowane: string[] }) {
  const [s, akcja, trwa] = useActionState(przydzielZapytanie.bind(null, numer), undefined);
  if (s?.ok) return <Kom s={s} />;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`p-${numer}`}>Firma dla {numer}</label>
      <select id={`p-${numer}`} name="instalatorId" className="pole min-h-9 w-56 py-1" required defaultValue={sugerowane[0] ?? ""}>
        <option value="" disabled>Wybierz firmę…</option>
        {firmy.map((f) => <option key={f.id} value={f.id}>{f.nazwa}{sugerowane.includes(f.id) ? " (z regionu)" : ""}</option>)}
      </select>
      <button className="przycisk min-h-9 px-4 py-1 text-sm" disabled={trwa}>Przydziel</button><Kom s={s} />
    </FormularzBezResetu>
  );
}
