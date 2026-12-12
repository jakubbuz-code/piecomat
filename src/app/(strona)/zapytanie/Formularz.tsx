"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Zgoda } from "@/components/formularze/Zgoda";
import { wyslijZapytanie } from "./akcje";
import { PolaAtrybucji } from "@/components/analityka/PolaAtrybucji";

export type TresciZgod = Record<string, { wersja: number; tresc: string | null }>;

export function FormularzZapytania({ ukryte, kod, tresci, pokazowy }: { ukryte: Record<string, string>; kod: string; tresci: TresciZgod; pokazowy: boolean }) {
  const [stan, akcja, trwa] = useActionState(wyslijZapytanie, undefined);
  // Znacznik czasu otwarcia formularza (sygnał antyspamowy: boty wysyłają w ułamku sekundy).
  const [t0] = useState(() => Date.now());
  const b = stan?.bledy ?? {};
  const w = stan?.wartosci ?? {};
  // Z JS wysyłamy bez automatycznego resetu formularza (React 19 czyści pola po akcji): po błędzie walidacji klient
  // nie traci wybranego terminu ani zaznaczonych zgód. Bez JS działa zwykłe `action`.
  const bezResetu = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dane = new FormData(e.currentTarget);
    startTransition(() => akcja(dane));
  };
  const blad = (t?: string, id?: string) => t && <p id={id} className="mt-1 text-sm font-semibold text-red-700" role="alert">{t}</p>;
  return (
    <form action={akcja} onSubmit={bezResetu} className="karta space-y-4 p-5 md:p-6" noValidate>
      <input type="hidden" name="t0" value={t0} />
      <PolaAtrybucji />
      {Object.entries(ukryte).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="strona">Strona internetowa (nie wypełniaj)</label>
        <input id="strona" name="strona" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="imie" className="etykieta">Imię</label>
        <input id="imie" name="imie" className="pole" autoComplete="given-name" defaultValue={w.imie ?? ""} required aria-describedby={b.imie ? "e-imie" : undefined} />
        {blad(b.imie, "e-imie")}
      </div>
      <div>
        <label htmlFor="telefon" className="etykieta">Telefon</label>
        <input id="telefon" name="telefon" className="pole" type="tel" inputMode="tel" autoComplete="tel" placeholder="np. 600 100 200" defaultValue={w.telefon ?? ""} required aria-describedby={b.telefon ? "e-telefon" : undefined} />
        {blad(b.telefon, "e-telefon")}
      </div>
      <div>
        <label htmlFor="email" className="etykieta">E-mail <span className="font-normal text-pomocniczy">(opcjonalnie, wyślemy podsumowanie i wycenę)</span></label>
        <input id="email" name="email" className="pole" type="email" autoComplete="email" defaultValue={w.email ?? ""} aria-describedby={b.email ? "e-email" : undefined} />
        {blad(b.email, "e-email")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="kod" className="etykieta">Kod pocztowy</label>
          <input id="kod" name="kod" className="pole" inputMode="numeric" autoComplete="postal-code" placeholder="00-000" defaultValue={w.kod ?? kod} required aria-describedby={b.kod ? "e-kod" : undefined} />
          {blad(b.kod, "e-kod")}
        </div>
        <div>
          <label htmlFor="termin" className="etykieta">Termin inwestycji</label>
          <select id="termin" name="termin" className="pole" defaultValue={w.termin ?? ""} required aria-describedby={b.termin ? "e-termin" : undefined}>
            <option value="" disabled>Wybierz</option>
            <option value="pilne">Pilnie</option>
            <option value="w_sezonie">W tym sezonie</option>
            <option value="do_3_miesiecy">W ciągu 3 miesięcy</option>
            <option value="do_6_miesiecy">W ciągu 6 miesięcy</option>
            <option value="nie_wiem">Jeszcze nie wiem</option>
          </select>
          {blad(b.termin, "e-termin")}
        </div>
      </div>
      <fieldset className="space-y-3 border-t border-ramka pt-4">
        <legend className="mb-1 text-sm font-semibold">Zgody (domyślnie niezaznaczone)</legend>
        {Object.entries(tresci).map(([r, t]) => <input key={r} type="hidden" name={`wersja_${r}`} value={t.wersja} />)}
        <Zgoda nazwa="zgodaTelefon" wymagana blad={b.zgodaTelefon}>{tresci.kontakt_telefoniczny?.tresc}</Zgoda>
        <Zgoda nazwa="zgodaInstalatorzy" wymagana blad={b.zgodaInstalatorzy}>{tresci.przekazanie_instalatorom?.tresc}</Zgoda>
        <Zgoda nazwa="zgodaMarketing">{tresci.marketing_email?.tresc}</Zgoda>
        <Zgoda nazwa="zgodaPrzeglady">{tresci.przypomnienia_przeglady?.tresc}</Zgoda>
      </fieldset>
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Wysyłanie…" : "Wyślij zapytanie"}</button>
      <p className="text-xs text-pomocniczy">Administratorem danych jest Piecomat. Szczegóły w <Link className="link" href="/polityka-prywatnosci">polityce prywatności</Link>.{pokazowy && " Wersja pokazowa: zapytanie nie jest zapisywane ani przekazywane."}</p>
    </form>
  );
}
