"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Zgoda } from "@/components/formularze/Zgoda";
import { bladPola, PORY, TERMINY, type PoleZapytania } from "@/components/formularze/walidacjaZapytania";
import { zdarzenieLejka } from "@/components/strona/zdarzenie";
import { wyslijZapytanie } from "./akcje";
import { PolaAtrybucji } from "@/components/analityka/PolaAtrybucji";

export type TresciZgod = Record<string, { wersja: number; tresc: string | null }>;

const KOLEJNOSC: PoleZapytania[] = ["pora", "termin", "imie", "telefon", "email", "kod"]; // kolejność jak w formularzu (focus na pierwszym błędzie)

export function FormularzZapytania({ ukryte, kod, miejsce, instalator, tresci, pokazowy }: {
  ukryte: Record<string, string>; kod: string; miejsce: string | null; instalator: string | null; tresci: TresciZgod; pokazowy: boolean;
}) {
  const [stan, akcja, trwa] = useActionState(wyslijZapytanie, undefined);
  // Znacznik czasu otwarcia formularza (sygnał antyspamowy: boty wysyłają w ułamku sekundy).
  const [t0] = useState(() => Date.now());
  const [lokalne, setLokalne] = useState<Partial<Record<PoleZapytania, string | null>>>({});
  const [edytujKod, setEdytujKod] = useState(!miejsce);
  const formularz = useRef<HTMLFormElement>(null);
  const w = stan?.wartosci ?? {};
  // Błąd lokalny (po wyjściu z pola) ma pierwszeństwo; po poprawieniu znika od razu.
  const b: Record<string, string | undefined> = { ...stan?.bledy };
  for (const [k, v] of Object.entries(lokalne)) { if (v === null) delete b[k]; else if (v) b[k] = v; }

  useEffect(() => { zdarzenieLejka("FORMULARZ_OTWARTY"); }, []);
  // Po błędach z serwera: focus na pierwszym błędnym polu.
  useEffect(() => {
    if (!stan?.bledy) return;
    const pierwsze = Object.keys(stan.bledy)[0];
    if (pierwsze) setTimeout(() => (formularz.current?.querySelector(`[name="${pierwsze}"]`) as HTMLElement | null)?.focus(), 0);
  }, [stan]);

  const sprawdz = (pole: PoleZapytania, wartosc: string) => setLokalne((s) => ({ ...s, [pole]: bladPola(pole, wartosc) }));
  const naWyjscie = (pole: PoleZapytania) => (e: React.FocusEvent<HTMLInputElement>) => { if (e.target.value !== "" || pole !== "email") sprawdz(pole, e.target.value); };
  const naZmiane = (pole: PoleZapytania) => (e: React.ChangeEvent<HTMLInputElement>) => { if (b[pole]) sprawdz(pole, e.target.value); };

  // Z JS wysyłamy bez automatycznego resetu (React 19 czyści pola po akcji). Najpierw walidacja w przeglądarce.
  const wyslij = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dane = new FormData(e.currentTarget);
    const bledy: Partial<Record<PoleZapytania, string | null>> = {};
    for (const p of KOLEJNOSC) bledy[p] = bladPola(p, String(dane.get(p) ?? ""));
    setLokalne(bledy);
    const pierwsze = KOLEJNOSC.find((p) => bledy[p]);
    if (pierwsze) {
      if (pierwsze === "kod") setEdytujKod(true);
      setTimeout(() => (formularz.current?.querySelector(`[name="${pierwsze}"]`) as HTMLElement | null)?.focus(), 0);
      return;
    }
    startTransition(() => akcja(dane));
  };

  const opis = (id: string, ...inne: (string | false | undefined)[]) => [...inne.filter(Boolean), b[id] ? `e-${id}` : ""].filter(Boolean).join(" ") || undefined;
  const blad = (pole: string) => b[pole] && <p id={`e-${pole}`} className="mt-1.5 flex gap-1.5 text-sm font-semibold text-red-700" role="alert"><span aria-hidden="true">!</span>{b[pole]}</p>;
  const kafel = "flex min-h-14 cursor-pointer flex-col justify-center rounded-2xl border-2 border-popiol bg-white px-3.5 py-2.5 text-left transition hover:border-plomien has-[:checked]:border-granat has-[:checked]:bg-biel has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-plomien";

  return (
    <form ref={formularz} action={akcja} onSubmit={wyslij} className="karta space-y-5 p-5 md:p-6" noValidate>
      <input type="hidden" name="t0" value={t0} />
      <PolaAtrybucji />
      {Object.entries(ukryte).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="strona">Strona internetowa (nie wypełniaj)</label>
        <input id="strona" name="strona" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset>
        <legend className="font-naglowek text-lg font-extrabold">1. Kiedy instalator może się odezwać?</legend>
        <p id="pora-info" className="mt-1 text-sm text-pomocniczy">Instalator dzwoni tylko w wybranej porze.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-invalid={b.pora ? true : undefined} aria-describedby={opis("pora", "pora-info")}>
          {PORY.map((p) => (
            <label key={p.w} className={kafel}>
              <input type="radio" name="pora" value={p.w} defaultChecked={w.pora === p.w} className="sr-only" onChange={() => sprawdz("pora", p.w)} />
              <span className="font-semibold leading-tight">{p.e}</span>
              <span className="text-xs text-pomocniczy">{p.o}</span>
            </label>
          ))}
        </div>
        {blad("pora")}
      </fieldset>

      <fieldset>
        <legend className="font-naglowek text-lg font-extrabold">2. Kiedy planujesz wymianę?</legend>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-invalid={b.termin ? true : undefined} aria-describedby={opis("termin")}>
          {TERMINY.map((t) => (
            <label key={t.w} className={kafel}>
              <input type="radio" name="termin" value={t.w} defaultChecked={w.termin === t.w} className="sr-only" onChange={() => sprawdz("termin", t.w)} />
              <span className="font-semibold leading-tight">{t.e}</span>
              {"o" in t && <span className="text-xs text-pomocniczy">{t.o}</span>}
            </label>
          ))}
        </div>
        {blad("termin")}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-naglowek text-lg font-extrabold">3. Komu potwierdzić termin oględzin?</legend>
        <div>
          <label htmlFor="imie" className="etykieta">Imię</label>
          <input id="imie" name="imie" className="pole" autoComplete="given-name" defaultValue={w.imie ?? ""} required aria-required="true"
            aria-invalid={b.imie ? true : undefined} aria-describedby={opis("imie")} onBlur={naWyjscie("imie")} onChange={naZmiane("imie")} />
          {blad("imie")}
        </div>
        <div>
          <label htmlFor="telefon" className="etykieta">Telefon</label>
          <input id="telefon" name="telefon" className="pole" type="tel" inputMode="tel" autoComplete="tel" placeholder="np. 600 100 200" defaultValue={w.telefon ?? ""} required aria-required="true"
            aria-invalid={b.telefon ? true : undefined} aria-describedby={opis("telefon", "telefon-obietnica")} onBlur={naWyjscie("telefon")} onChange={naZmiane("telefon")} />
          {blad("telefon")}
          <p id="telefon-obietnica" className="mt-2 flex gap-2.5 rounded-2xl border border-dotacja/25 bg-dotacja/5 px-3.5 py-2.5 text-sm text-granat">
            <span aria-hidden="true" className="mt-0.5 text-dotacja">✓</span>
            <span><b>Twoje dane dostanie tylko {instalator ? instalator : "jeden instalator z Twojego powiatu"}</b>{instalator ? " – jeden instalator z Twojego powiatu" : ""}, w wybranej przez Ciebie porze. Nie sprzedajemy numeru innym firmom.</span>
          </p>
        </div>
        <div>
          <label htmlFor="email" className="etykieta">E-mail <span className="font-normal text-pomocniczy">(opcjonalnie – wyślemy potwierdzenie i link do zdjęć)</span></label>
          <input id="email" name="email" className="pole" type="email" inputMode="email" autoComplete="email" defaultValue={w.email ?? ukryte.email ?? ""}
            aria-invalid={b.email ? true : undefined} aria-describedby={opis("email")} onBlur={naWyjscie("email")} onChange={naZmiane("email")} />
          {blad("email")}
        </div>
        {edytujKod || b.kod ? (
          <div>
            <label htmlFor="kod" className="etykieta">Kod pocztowy domu</label>
            <input id="kod" name="kod" className="pole max-w-40" inputMode="numeric" autoComplete="postal-code" placeholder="00-000" maxLength={6} defaultValue={w.kod ?? kod} required aria-required="true"
              aria-invalid={b.kod ? true : undefined} aria-describedby={opis("kod", "kod-info")} onBlur={naWyjscie("kod")} onChange={naZmiane("kod")} />
            <p id="kod-info" className="mt-1 text-sm text-pomocniczy">Po kodzie wybieramy instalatora, który działa w Twoim powiecie.</p>
            {blad("kod")}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-biel px-4 py-3 text-sm">
            <input type="hidden" name="kod" value={kod} />
            <span><span className="text-pomocniczy">Dom: </span><b>{kod}</b>{miejsce ? ` · ${miejsce}` : ""}</span>
            <button type="button" className="link min-h-11" onClick={() => setEdytujKod(true)}>Zmień kod</button>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-3 border-t border-ramka pt-4">
        <legend className="mb-1 text-sm font-semibold">Zgody (domyślnie niezaznaczone)</legend>
        {Object.entries(tresci).map(([r, t]) => <input key={r} type="hidden" name={`wersja_${r}`} value={t.wersja} />)}
        <Zgoda nazwa="zgodaTelefon" wymagana blad={b.zgodaTelefon}>{tresci.kontakt_telefoniczny?.tresc}</Zgoda>
        <Zgoda nazwa="zgodaInstalatorzy" wymagana blad={b.zgodaInstalatorzy}>{tresci.przekazanie_instalatorom?.tresc}</Zgoda>
        <p className="pl-8 text-xs text-pomocniczy">W praktyce: zapytanie dostaje jeden instalator. Jeśli nie przyjmie go na czas, przekazujemy je kolejnemu – nigdy kilku firmom naraz.</p>
        <Zgoda nazwa="zgodaMarketing">{tresci.marketing_email?.tresc}</Zgoda>
        <Zgoda nazwa="zgodaPrzeglady">{tresci.przypomnienia_przeglady?.tresc}</Zgoda>
      </fieldset>
      <button className="przycisk min-h-14 w-full text-base" disabled={trwa}>{trwa ? "Wysyłanie…" : "Umawiam oględziny"}</button>
      <p className="text-sm text-pomocniczy">Instalator płaci nam za umówione z Tobą spotkanie. Ty nie płacisz nic, a oględziny i wycena do niczego nie zobowiązują.</p>
      <p className="text-xs text-pomocniczy">Administratorem danych jest Piecomat. Szczegóły w <Link className="link" href="/polityka-prywatnosci">polityce prywatności</Link>.{pokazowy && " Wersja pokazowa: zapytanie nie jest zapisywane ani przekazywane."}</p>
    </form>
  );
}
