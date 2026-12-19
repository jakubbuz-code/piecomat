"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Zgoda } from "@/components/formularze/Zgoda";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";
import { wyslijKarteDomu } from "./akcjeKartyDomu";
import { zdarzenieLejka } from "@/components/strona/zdarzenie";

export type TrescZgody = { wersja: number; tresc: string | null };

/** Formularz „Wyślij mi kartę domu (PDF)”: tylko e-mail, bez telefonu; zgoda marketingowa opcjonalna. */
export function FormularzKartyDomu({ parametry, zgodaMarketing, ciemny = false, linkPdf }: { parametry: string; zgodaMarketing: TrescZgody; ciemny?: boolean; linkPdf?: string }) {
  const [stan, akcja, trwa] = useActionState(wyslijKarteDomu, undefined);
  const [blad, setBlad] = useState<string | null>(null);
  const pole = useRef<HTMLInputElement>(null);
  const bladTekst = blad ?? stan?.blad ?? null;
  useEffect(() => {
    if (stan?.blad) pole.current?.focus();
    if (stan?.ok) zdarzenieLejka("KARTA_DOMU_EMAIL");
  }, [stan]);
  const sprawdz = (v: string) => setBlad(v.trim() === "" ? null : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()) ? null : "Podaj poprawny adres e-mail, np. jan@poczta.pl.");

  if (stan?.ok) {
    return (
      <div className="rounded-2xl border border-dotacja/30 bg-dotacja/5 p-4 text-sm text-dotacja" role="status">
        <p className="font-semibold">{stan.komunikat}</p>
        {linkPdf && <a href={linkPdf} className="link mt-2 inline-block" onClick={() => zdarzenieLejka("KARTA_DOMU_PDF")}>Pobierz kartę od razu (PDF)</a>}
      </div>
    );
  }
  return (
    <FormularzBezResetu action={akcja} stan={stan} className="space-y-3" noValidate>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="strona-karta">Strona (nie wypełniaj)</label>
        <input id="strona-karta" name="strona" tabIndex={-1} autoComplete="off" />
      </div>
      <input type="hidden" name="parametry" value={parametry} />
      <input type="hidden" name="wersja_marketing_email" value={zgodaMarketing.wersja} />
      <div>
        <label htmlFor="karta-email" className="etykieta">Twój e-mail</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input ref={pole} id="karta-email" name="email" type="email" inputMode="email" className="pole" autoComplete="email" placeholder="jan@poczta.pl" defaultValue={stan?.email ?? ""}
            onBlur={(e) => sprawdz(e.target.value)} onChange={(e) => blad && sprawdz(e.target.value)}
            aria-invalid={bladTekst ? true : undefined} aria-describedby={`karta-email-info${bladTekst ? " karta-email-blad" : ""}`} required />
          <button className="przycisk-drugi shrink-0" disabled={trwa}>{trwa ? "Wysyłanie…" : "Wyślij kartę"}</button>
        </div>
        {bladTekst && <p id="karta-email-blad" className="mt-1 text-sm font-semibold text-red-700" role="alert">{bladTekst}</p>}
        <p id="karta-email-info" className={`mt-1.5 text-sm ${ciemny ? "text-biel/70" : "text-pomocniczy"}`}>Bez telefonu. Nikt nie zadzwoni – karta nie trafia do instalatora.</p>
      </div>
      <Zgoda nazwa="zgodaMarketing">{zgodaMarketing.tresc} Kartę dostaniesz także bez tej zgody.</Zgoda>
    </FormularzBezResetu>
  );
}
