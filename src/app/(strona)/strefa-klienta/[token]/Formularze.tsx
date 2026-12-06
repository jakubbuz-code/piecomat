"use client";

import { useActionState, useState } from "react";
import { Zgoda } from "@/components/formularze/Zgoda";
import { RATA_DO_WERYFIKACJI } from "@/lib/finansowanie/reguly";
import { zlote } from "@/lib/portfel/ustawienia";
import {
  akcjaDokument, akcjaFinansowanie, akcjaNowyLink, akcjaOdhacz, akcjaOpinia, akcjaPotwierdzPrzeglad, akcjaPrzypomnienia,
  akcjaRozpocznijWniosek, akcjaUsunDane, type Stan,
} from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

function Komunikat({ s }: { s: Stan }) {
  if (s?.blad) return <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>;
  if (s?.ok) return <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p>;
  return null;
}

export function PotwierdzPrzeglad({ token }: { token: string }) {
  const [s, akcja, trwa] = useActionState(akcjaPotwierdzPrzeglad.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3">
      <button className="przycisk" disabled={trwa || !!s?.ok}>{trwa ? "Wysyłam…" : "Potwierdzam, chcę umówić przegląd"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

/** trescZgody / wersjaZgody – aktualna treść zgody „przypomnienia_przeglady” z panelu (wersja trafia do logu zgód). */
export function Przypomnienia({ token, wlaczone, trescZgody, wersjaZgody }: { token: string; wlaczone: boolean; trescZgody: string; wersjaZgody: number }) {
  const [s, akcja, trwa] = useActionState(akcjaPrzypomnienia.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3">
      <input type="hidden" name="wlacz" value={wlaczone ? "nie" : "tak"} />
      <input type="hidden" name="wersja_przypomnienia_przeglady" value={wersjaZgody} />
      <button className="przycisk-drugi w-full" disabled={trwa}>{wlaczone ? "Wyłącz przypomnienia o przeglądach" : "Włącz przypomnienia o przeglądach"}</button>
      {!wlaczone && <p className="mt-1 text-xs text-pomocniczy">Włączenie oznacza zgodę: „{trescZgody}” (możesz ją wycofać jednym kliknięciem).</p>}
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function Opinia({ token }: { token: string }) {
  const [s, akcja, trwa] = useActionState(akcjaOpinia.bind(null, token), undefined);
  const [ocena, setOcena] = useState(0);
  if (s?.ok) return <Komunikat s={s} />;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3 space-y-3">
      <fieldset>
        <legend className="etykieta">Ocena instalatora</legend>
        <div className="flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-3xl leading-none has-focus-visible:outline-3 has-focus-visible:outline-plomien has-focus-visible:outline-solid" title={`${n} / 5`}>
              <input type="radio" name="ocena" value={n} className="sr-only" checked={ocena === n} onChange={() => setOcena(n)} required />
              <span aria-hidden className={n <= ocena ? "text-plomien" : "text-popiol"}>★</span>
              <span className="sr-only">{n} z 5</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div><label className="etykieta" htmlFor="komentarz">Komentarz (opcjonalnie)</label>
        <textarea id="komentarz" name="komentarz" maxLength={2000} rows={3} className="pole" /></div>
      <button className="przycisk" disabled={trwa}>{trwa ? "Wysyłam…" : "Wyślij opinię"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function RozpocznijWniosek({ token }: { token: string }) {
  const [s, akcja, trwa] = useActionState(akcjaRozpocznijWniosek.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3">
      <button className="przycisk" disabled={trwa}>Zaczynam przygotowanie wniosku</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function DodajDokument({ token, pozycje }: { token: string; pozycje: { klucz: string; nazwa: string }[] }) {
  const [s, akcja, trwa] = useActionState(akcjaDokument.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-4 space-y-3 rounded-2xl border border-ramka p-4">
      <div><label className="etykieta" htmlFor="klucz-dok">Dokument</label>
        <select id="klucz-dok" name="klucz" className="pole" required defaultValue="">
          <option value="" disabled>Wybierz pozycję z listy…</option>
          {pozycje.map((p) => <option key={p.klucz} value={p.klucz}>{p.nazwa}</option>)}
        </select></div>
      <div><label className="etykieta" htmlFor="plik-dok">Plik (PDF, JPG, PNG, WebP, HEIC; maks. 10 MB)</label>
        <input id="plik-dok" name="plik" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic" className="pole" required /></div>
      <button className="przycisk-drugi" disabled={trwa}>{trwa ? "Przesyłam…" : "Dodaj dokument"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function Odhacz({ token, klucz, gotowe }: { token: string; klucz: string; gotowe: boolean }) {
  const [s, akcja, trwa] = useActionState(akcjaOdhacz.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="inline">
      <input type="hidden" name="klucz" value={klucz} />
      <input type="hidden" name="gotowe" value={gotowe ? "nie" : "tak"} />
      <button className="link text-xs" disabled={trwa}>{gotowe ? "cofnij oznaczenie" : "oznacz jako gotowe"}</button>
      {s?.blad && <span role="alert" className="ml-2 text-xs text-red-700">{s.blad}</span>}
    </FormularzBezResetu>
  );
}

export interface ParametryFinansowania {
  partner: string; okresyMies: number[]; kwotaMinGrosze: number | null; kwotaMaxGrosze: number | null;
  /** Rata z przykładu reprezentatywnego partnera (sformatowana) – Piecomat sam nie liczy rat. */
  rataPrzykladu: string; kwotaPrzykladu: string; okresPrzykladu: number | null;
  /** Obowiązująca treść zgody (z panelu, {partner} = nazwa partnera). */
  trescZgody: string;
  /** Wersja tej treści – pole ukryte, do logu zgód. */
  wersjaZgody: number;
}

/** Zapytanie o finansowanie. Bez własnego wyliczenia raty: ratę dla wybranej kwoty i okresu podaje partner. */
export function Finansowanie({ token, p }: { token: string; p: ParametryFinansowania }) {
  const [s, akcja, trwa] = useActionState(akcjaFinansowanie.bind(null, token), undefined);
  const [kwota, setKwota] = useState("");
  const [okres, setOkres] = useState(String(p.okresyMies[0]));
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="etykieta" htmlFor="kwota-kr">Kwota (zł)</label>
          <input id="kwota-kr" name="kwota" inputMode="decimal" className="pole" value={kwota} onChange={(e) => setKwota(e.target.value)} required /></div>
        <div><label className="etykieta" htmlFor="okres-kr">Okres (miesiące)</label>
          <select id="okres-kr" name="okres" className="pole" value={okres} onChange={(e) => setOkres(e.target.value)}>
            {p.okresyMies.map((o) => <option key={o} value={o}>{o}</option>)}
          </select></div>
      </div>
      {(p.kwotaMinGrosze != null || p.kwotaMaxGrosze != null) && <p className="text-xs text-pomocniczy">Kwota u partnera: {p.kwotaMinGrosze != null ? `od ${zlote(p.kwotaMinGrosze)}` : ""} {p.kwotaMaxGrosze != null ? `do ${zlote(p.kwotaMaxGrosze)}` : ""}</p>}
      <p className="rounded-xl bg-biel px-3 py-2 text-sm">
        Rata dla wybranej kwoty i okresu: <strong>{RATA_DO_WERYFIKACJI}</strong>
        <span className="block text-xs text-pomocniczy">Przykład reprezentatywny partnera ({p.partner}): rata {p.rataPrzykladu}{p.okresPrzykladu != null ? ` przy kwocie ${p.kwotaPrzykladu} na ${p.okresPrzykladu} mies.` : ""}. Nie jest to oferta – decyzję i warunki podaje partner.</span>
      </p>
      <input type="hidden" name="wersja_przekazanie_partnerowi_finansowemu" value={p.wersjaZgody} />
      <Zgoda nazwa="zgodaFinansowanie">{p.trescZgody.replaceAll("{partner}", p.partner)}</Zgoda>
      <button className="przycisk" disabled={trwa}>{trwa ? "Wysyłam…" : "Wyślij zapytanie do partnera"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function UsunDane({ token }: { token: string }) {
  const [s, akcja, trwa] = useActionState(akcjaUsunDane.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} onSubmit={(e) => { if (!confirm("Zgłosić żądanie usunięcia danych tego zapytania?")) e.preventDefault(); }}>
      <button className="przycisk-drugi w-full" disabled={trwa || !!s?.ok}>Usuń moje dane</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function NowyLink() {
  const [s, akcja, trwa] = useActionState(akcjaNowyLink, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-4 space-y-3">
      <div><label className="etykieta" htmlFor="numer">Numer zapytania</label><input id="numer" name="numer" className="pole" placeholder="PCM-…" required maxLength={40} /></div>
      <div><label className="etykieta" htmlFor="email">E-mail podany w zapytaniu</label><input id="email" name="email" type="email" className="pole" required maxLength={120} /></div>
      <button className="przycisk" disabled={trwa}>Wyślij nowy link</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}
