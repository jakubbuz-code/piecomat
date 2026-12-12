"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";
import { Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { POZYCJE_ZAKRESU, RODZAJE_URZADZEN, type PunktListy, type RodzajUrzadzenia, type StatusPunktu } from "@/lib/sprawdzOferty/lista";
import { poprosOWeryfikacje, sprawdzOferte } from "./akcje";
import { ZGODA_SPRAWDZENIA } from "./tresci";

const STYL: Record<StatusPunktu, { etykieta: string; ikona: string; kolor: string; odznaka: "ok" | "weryfikacja" | "blad" | "neutralna" }> = {
  ok: { etykieta: "w porządku", ikona: "check", kolor: "text-dotacja bg-dotacja/10", odznaka: "ok" },
  info: { etykieta: "informacja", ikona: "info", kolor: "text-granat bg-popiol", odznaka: "neutralna" },
  uwaga: { etykieta: "zapytaj", ikona: "ostrzezenie", kolor: "text-amber-800 bg-amber-50", odznaka: "weryfikacja" },
  brak: { etykieta: "brakuje", ikona: "pytanie", kolor: "text-red-700 bg-red-50", odznaka: "blad" },
  do_weryfikacji: { etykieta: "do weryfikacji", ikona: "info", kolor: "text-amber-800 bg-amber-50", odznaka: "weryfikacja" },
};

function Punkt({ p }: { p: PunktListy }) {
  const s = STYL[p.status];
  return (
    <li className="flex gap-3 py-3">
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${s.kolor}`} aria-hidden="true"><Ikona nazwa={s.ikona} className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold">{p.tytul}</p>
          <Odznaka rodzaj={s.odznaka}>{s.etykieta}</Odznaka>
          {p.demo && <Odznaka rodzaj="demo">demo</Odznaka>}
        </div>
        <p className="mt-1 text-sm text-pomocniczy">{p.opis}</p>
        {p.pytanie && <p className="mt-1 text-sm"><span className="font-semibold text-granat">Zapytaj instalatora: </span>{p.pytanie}</p>}
        {p.link && (p.link.href.startsWith("/")
          ? <Link href={p.link.href} className="link mt-1 inline-block text-sm">{p.link.tekst}</Link>
          : <a href={p.link.href} className="link mt-1 inline-block text-sm" target="_blank" rel="noopener noreferrer">{p.link.tekst}</a>)}
      </div>
    </li>
  );
}

const Blad = ({ id, tekst }: { id: string; tekst?: string }) => (tekst ? <p id={id} className="mt-1 text-sm font-semibold text-red-700" role="alert">{tekst}</p> : null);

export function FormularzOferty() {
  const [stan, akcja, trwa] = useActionState(sprawdzOferte, undefined);
  const [prosba, akcjaProsby, wysylanie] = useActionState(poprosOWeryfikacje, undefined);
  const [rodzaj, ustawRodzaj] = useState<RodzajUrzadzenia>("pompa");
  const wyniki = useRef<HTMLElement>(null);

  useEffect(() => {
    if (stan?.lista) wyniki.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [stan]);

  const pozycje = POZYCJE_ZAKRESU.filter((p) => !p.dla || p.dla.includes(rodzaj));
  const pytania = stan?.lista?.filter((p) => p.pytanie) ?? [];
  const d = stan?.dane;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-start">
      <FormularzBezResetu action={akcja} className="karta space-y-5 p-5 md:p-6" noValidate>
        <fieldset>
          <legend className="etykieta">Co jest w ofercie?</legend>
          <div className="flex flex-wrap gap-2">
            {RODZAJE_URZADZEN.map((r) => (
              <label key={r.id} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${rodzaj === r.id ? "border-granat bg-granat text-white" : "border-popiol bg-white text-granat"}`}>
                <input type="radio" name="rodzaj" value={r.id} checked={rodzaj === r.id} onChange={() => ustawRodzaj(r.id)} className="sr-only" />
                {r.nazwa}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="model" className="etykieta">Producent i model</label>
          <input id="model" name="model" className="pole" placeholder="np. tak jak w ofercie: producent, oznaczenie modelu" autoComplete="off" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="moc" className="etykieta">Moc (kW)</label>
            <input id="moc" name="moc" inputMode="decimal" className="pole" placeholder="brak w ofercie?" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="cena" className="etykieta">Cena brutto (zł)</label>
            <input id="cena" name="cena" inputMode="numeric" className="pole" placeholder="łącznie" autoComplete="off" />
          </div>
        </div>
        <fieldset>
          <legend className="etykieta">Co obejmuje oferta? <span className="font-normal text-pomocniczy">(zaznacz, co jest na piśmie)</span></legend>
          <div className="space-y-1">
            {pozycje.map((p) => (
              <label key={p.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-1 py-2 text-sm hover:bg-biel">
                <input type="checkbox" name="zakres" value={p.id} className="mt-0.5 h-5 w-5 shrink-0 accent-zar" />
                <span>{p.nazwa}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="opis" className="etykieta">Wklej treść oferty lub opisz ją <span className="font-normal text-pomocniczy">(opcjonalnie)</span></label>
          <textarea id="opis" name="opis" rows={5} maxLength={4000} className="pole py-3" placeholder="Np. jak instalator policzył moc, warunki płatności, zaliczka, gwarancja, obietnice dotacji…" />
          <p className="mt-1 text-xs text-pomocniczy">Usuń z wklejanego tekstu swoje dane osobowe – nie są potrzebne do sprawdzenia.</p>
        </div>
        <details className="rounded-xl border border-popiol bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold text-granat">Znasz przedział mocy z doboru Piecomatu?</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><label htmlFor="mocOd" className="etykieta">Od (kW)</label><input id="mocOd" name="mocOd" inputMode="decimal" className="pole" /></div>
            <div><label htmlFor="mocDo" className="etykieta">Do (kW)</label><input id="mocDo" name="mocDo" inputMode="decimal" className="pole" /></div>
          </div>
          <p className="mt-2 text-xs text-pomocniczy">Nie znasz? <Link href="/dobor" className="link">Policz w doborze</Link> – zajmie to kilka minut.</p>
        </details>
        {stan?.blad && <p className="text-sm font-semibold text-red-700" role="alert">{stan.blad}</p>}
        <button className="przycisk w-full" disabled={trwa}>{trwa ? "Sprawdzam…" : "Sprawdź ofertę"}</button>
        <p className="text-xs text-pomocniczy">Lista kontrolna powstaje automatycznie i niczego nie zapisujemy. To nie jest ekspertyza ani ocena firmy.</p>
      </FormularzBezResetu>

      <section ref={wyniki} aria-live="polite" className="scroll-mt-20 space-y-4" aria-labelledby="wynik-tytul">
        {!stan?.lista ? (
          <div className="karta p-5 md:p-6">
            <h2 id="wynik-tytul" className="text-xl">Co sprawdzimy</h2>
            <ul className="mt-3 space-y-2 text-sm text-pomocniczy">
              {["Czy podano moc i jak ją policzono (i czy pasuje do doboru).", "Czy model jest w naszej bazie i jaki ma status listy ZUM.", "Czy cena da się zestawić z ceną urządzenia z naszych danych – tylko gdy je mamy.", "Czy zakres obejmuje osprzęt ze schematu producenta, uruchomienie, demontaż i dokumenty do dotacji.", "Czy oferta nie obiecuje rzeczy, których wykonawca nie może zagwarantować."].map((t) => (
                <li key={t} className="flex gap-2"><Ikona nazwa="check" className="mt-0.5 h-4 w-4 shrink-0 text-dotacja" />{t}</li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <div className="karta p-5 md:p-6">
              <h2 id="wynik-tytul" className="text-xl">Lista kontrolna oferty</h2>
              <p className="mt-1 text-sm text-pomocniczy">
                {stan.lista.filter((p) => p.status === "brak" || p.status === "uwaga").length} punktów do wyjaśnienia, {stan.lista.filter((p) => p.status === "do_weryfikacji").length} do weryfikacji.
              </p>
              <ul className="mt-2 divide-y divide-ramka">{stan.lista.map((p) => <Punkt key={p.id} p={p} />)}</ul>
            </div>
            {pytania.length > 0 && (
              <div className="karta p-5 md:p-6">
                <h2 className="text-xl">Pytania do instalatora</h2>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">{pytania.map((p) => <li key={p.id}>{p.pytanie}</li>)}</ol>
                <p className="mt-3 text-xs text-pomocniczy">Skopiuj je i wyślij wykonawcy – dobra firma odpowie na piśmie.</p>
              </div>
            )}

            <div className="karta border-plomien/40 p-5 md:p-6">
              <h2 className="text-xl">Poproś o ręczne sprawdzenie</h2>
              <p className="mt-1 text-sm text-pomocniczy">Przejrzymy ofertę z dokumentacją producenta i odpiszemy e-mailem z listą pytań. Ofertę możesz dołączyć jako PDF lub zdjęcie. Nie przekazujemy jej instalatorom.</p>
              {prosba?.ok ? (
                <p className="mt-4 rounded-2xl border border-dotacja/25 bg-dotacja/5 px-4 py-3 text-sm text-dotacja" role="status">{prosba.komunikat}</p>
              ) : (
                <FormularzBezResetu action={akcjaProsby} stan={prosba} className="mt-4 space-y-4" encType="multipart/form-data" noValidate>
                  <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                    <label htmlFor="strona-so">Strona (nie wypełniaj)</label>
                    <input id="strona-so" name="strona" tabIndex={-1} autoComplete="off" />
                  </div>
                  {d && (
                    <>
                      <input type="hidden" name="rodzaj" value={d.rodzaj} />
                      <input type="hidden" name="model" value={d.model} />
                      <input type="hidden" name="moc" value={d.mocKw ?? ""} />
                      <input type="hidden" name="cena" value={d.cenaBrutto ?? ""} />
                      <input type="hidden" name="opis" value={d.opis} />
                      <input type="hidden" name="mocOd" value={d.mocZDoboru?.[0] ?? ""} />
                      <input type="hidden" name="mocDo" value={d.mocZDoboru?.[1] ?? ""} />
                      {d.zakres.map((z) => <input key={z} type="hidden" name="zakres" value={z} />)}
                    </>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="imie" className="etykieta">Imię</label>
                      <input id="imie" name="imie" className="pole" autoComplete="given-name" aria-describedby={prosba?.bledy?.imie ? "e-imie" : undefined} />
                      <Blad id="e-imie" tekst={prosba?.bledy?.imie} />
                    </div>
                    <div>
                      <label htmlFor="email-so" className="etykieta">E-mail</label>
                      <input id="email-so" name="email" type="email" className="pole" autoComplete="email" aria-describedby={prosba?.bledy?.email ? "e-email-so" : undefined} />
                      <Blad id="e-email-so" tekst={prosba?.bledy?.email} />
                    </div>
                    <div>
                      <label htmlFor="telefon" className="etykieta">Telefon <span className="font-normal text-pomocniczy">(opcjonalnie)</span></label>
                      <input id="telefon" name="telefon" type="tel" inputMode="tel" className="pole" autoComplete="tel" />
                      <Blad id="e-telefon" tekst={prosba?.bledy?.telefon} />
                    </div>
                    <div>
                      <label htmlFor="kodPocztowy" className="etykieta">Kod pocztowy <span className="font-normal text-pomocniczy">(opcjonalnie)</span></label>
                      <input id="kodPocztowy" name="kodPocztowy" inputMode="numeric" className="pole" placeholder="00-000" autoComplete="postal-code" />
                      <Blad id="e-kod" tekst={prosba?.bledy?.kodPocztowy} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="plik" className="etykieta">Plik oferty <span className="font-normal text-pomocniczy">(PDF, JPG, PNG, HEIC – do 10 MB, opcjonalnie)</span></label>
                    <input id="plik" name="plik" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-przycisk file:border-0 file:bg-granat file:px-4 file:font-semibold file:text-white" />
                    <Blad id="e-plik" tekst={prosba?.bledy?.plik} />
                  </div>
                  <label htmlFor="zgoda-so" className="flex cursor-pointer items-start gap-3 text-sm">
                    <input id="zgoda-so" name="zgoda" type="checkbox" value="tak" className="mt-0.5 h-5 w-5 shrink-0 accent-zar" />
                    <span>{ZGODA_SPRAWDZENIA} <span className="text-pomocniczy">(wymagana)</span></span>
                  </label>
                  <Blad id="e-zgoda" tekst={prosba?.bledy?.zgoda} />
                  {prosba?.blad && !prosba.bledy && <p className="text-sm font-semibold text-red-700" role="alert">{prosba.blad}</p>}
                  <button className="przycisk w-full" disabled={wysylanie}>{wysylanie ? "Wysyłanie…" : "Poproś o sprawdzenie"}</button>
                  <p className="text-xs text-pomocniczy">Administratorem danych jest Piecomat. Szczegóły w <Link href="/polityka-prywatnosci" className="link">polityce prywatności</Link>. Termin odpowiedzi – do uzupełnienia przez właściciela.</p>
                </FormularzBezResetu>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
