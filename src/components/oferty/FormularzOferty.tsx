"use client";

import { useActionState, useState } from "react";
import { zglosOferteKlienta, type StanOferty } from "@/app/(strona)/dobor/wynik/akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export function FormularzOferty({ slug, nazwa, zgoda, kategoria, kod }: { slug: string; nazwa: string; zgoda: string; kategoria: string; kod: string }) {
  const [otwarty, ustawOtwarty] = useState(false);
  const [s, akcja, trwa] = useActionState<StanOferty, FormData>(zglosOferteKlienta, undefined);
  if (s?.ok) return <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p>;
  if (!otwarty) return <button type="button" className="przycisk-drugi mt-3 min-h-10 px-4 text-sm" onClick={() => ustawOtwarty(true)}>Poproś o ofertę</button>;
  const blad = (k: string) => s?.bledy?.[k] && <p className="mt-1 text-xs font-semibold text-red-700">{s.bledy[k]}</p>;
  const id = (k: string) => `${slug}-${k}`;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3 space-y-2 text-sm" aria-label={`Zapytanie o ofertę: ${nazwa}`}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kategoria" value={kategoria} />
      <div className="hidden" aria-hidden><label htmlFor={id("strona")}>Strona</label><input id={id("strona")} name="strona" tabIndex={-1} autoComplete="off" /></div>
      <div><label className="etykieta" htmlFor={id("imie")}>Imię</label><input id={id("imie")} name="imie" className="pole" required autoComplete="given-name" />{blad("imie")}</div>
      <div><label className="etykieta" htmlFor={id("telefon")}>Telefon</label><input id={id("telefon")} name="telefon" className="pole" required inputMode="tel" autoComplete="tel" />{blad("telefon")}</div>
      <div><label className="etykieta" htmlFor={id("email")}>E-mail (opcjonalnie)</label><input id={id("email")} name="email" type="email" className="pole" autoComplete="email" />{blad("email")}</div>
      <div><label className="etykieta" htmlFor={id("kod")}>Kod pocztowy</label><input id={id("kod")} name="kod" className="pole" defaultValue={kod} inputMode="numeric" autoComplete="postal-code" />{blad("kod")}</div>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="zgoda" value="tak" className="mt-0.5 h-5 w-5 shrink-0" /><span>{zgoda}</span></label>
      {blad("zgoda")}
      <button className="przycisk min-h-10 px-4 text-sm" disabled={trwa}>{trwa ? "Wysyłam…" : "Wyślij do partnera"}</button>
      {s?.blad && <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p>}
    </FormularzBezResetu>
  );
}
