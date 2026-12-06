"use client";

import { useActionState } from "react";
import { zlote } from "@/lib/portfel/ustawienia";
import { akcjaAnulujPlatnosc, akcjaOdstap, akcjaPlatnosc, akcjaZaplacTestowo, type Stan } from "../akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

function Komunikat({ s }: { s: Stan }) {
  if (s?.blad) return <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>;
  if (s?.ok) return <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p>;
  return null;
}

interface Opcja { rodzaj: string; kwotaGrosze: number; opis: string }

/** Wybór zaliczki / całości / dopłaty; przy nowym zamówieniu – dane dostawy i akceptacja regulaminu. */
export function FormularzPlatnosci({ token, opcje, nowe, domyslne, wersjaRegulaminu, szkicRegulaminu }: {
  token: string; opcje: Opcja[]; nowe: boolean; domyslne: { odbiorca: string; kodPocztowy: string; telefon: string };
  wersjaRegulaminu: number; szkicRegulaminu: boolean;
}) {
  const [s, akcja, trwa] = useActionState(akcjaPlatnosc.bind(null, token), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-4">
      <input type="hidden" name="nowe" value={nowe ? "tak" : "nie"} />
      {nowe && (
        <fieldset className="space-y-3">
          <legend className="font-semibold">Adres dostawy</legend>
          <p className="text-xs text-pomocniczy">Towar wyślemy z hurtowni bezpośrednio na ten adres.</p>
          <div><label className="etykieta" htmlFor="odbiorca">Imię i nazwisko albo firma</label><input id="odbiorca" name="odbiorca" className="pole" required maxLength={120} defaultValue={domyslne.odbiorca} autoComplete="name" /></div>
          <div><label className="etykieta" htmlFor="ulica">Ulica i numer</label><input id="ulica" name="ulica" className="pole" required maxLength={160} autoComplete="street-address" /></div>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <div><label className="etykieta" htmlFor="kodPocztowy">Kod pocztowy</label><input id="kodPocztowy" name="kodPocztowy" className="pole" required pattern="\d{2}-\d{3}" inputMode="numeric" defaultValue={domyslne.kodPocztowy} autoComplete="postal-code" /></div>
            <div><label className="etykieta" htmlFor="miejscowosc">Miejscowość</label><input id="miejscowosc" name="miejscowosc" className="pole" required maxLength={80} autoComplete="address-level2" /></div>
          </div>
          <div><label className="etykieta" htmlFor="telefon">Telefon dla kuriera</label><input id="telefon" name="telefon" className="pole" required inputMode="tel" defaultValue={domyslne.telefon} autoComplete="tel" /></div>
          <div className="space-y-1 text-sm">
            <p className="font-semibold">Kupuję jako</p>
            <label className="flex items-center gap-2"><input type="radio" name="konsument" value="tak" required /> konsument (osoba prywatna)</label>
            <label className="flex items-center gap-2"><input type="radio" name="konsument" value="nie" /> firma</label>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="regulamin" value="tak" required className="mt-1" />
            <span>Akceptuję <a href="/regulamin-sprzedazy" target="_blank" className="link">regulamin sprzedaży</a> (wersja {wersjaRegulaminu}{szkicRegulaminu ? ", szkic" : ""}).</span>
          </label>
        </fieldset>
      )}
      <fieldset className="space-y-2">
        <legend className="font-semibold">Forma płatności</legend>
        {opcje.map((o, i) => (
          <label key={o.rodzaj} className="flex items-center justify-between gap-3 rounded-xl border border-ramka p-3 text-sm">
            <span className="flex items-center gap-2"><input type="radio" name="rodzaj" value={o.rodzaj} defaultChecked={i === 0} required /> {o.opis}</span>
            <strong>{zlote(o.kwotaGrosze)}</strong>
          </label>
        ))}
      </fieldset>
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Chwilę…" : "Przejdź do płatności"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function BramkaTestowa({ token, platnoscId }: { token: string; platnoscId: string }) {
  const [s1, zaplac, t1] = useActionState(akcjaZaplacTestowo.bind(null, token, platnoscId), undefined);
  const [s2, anuluj, t2] = useActionState(akcjaAnulujPlatnosc.bind(null, token, platnoscId), undefined);
  return (
    <div className="flex flex-wrap gap-3">
      <FormularzBezResetu action={zaplac} stan={s1}><button className="przycisk" disabled={t1 || t2}>{t1 ? "Chwilę…" : "Zapłać (test)"}</button><Komunikat s={s1} /></FormularzBezResetu>
      <FormularzBezResetu action={anuluj} stan={s2}><button className="przycisk-drugi" disabled={t1 || t2}>Anuluj</button><Komunikat s={s2} /></FormularzBezResetu>
    </div>
  );
}

export function Odstapienie({ token }: { token: string }) {
  const [s, akcja, trwa] = useActionState(akcjaOdstap.bind(null, token), undefined);
  if (s?.ok) return <Komunikat s={s} />;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-3 space-y-2">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="potwierdzam" value="tak" required className="mt-1" />
        <span>Oświadczam, że odstępuję od umowy sprzedaży tego zestawu.</span>
      </label>
      <button className="przycisk-drugi" disabled={trwa}>{trwa ? "Wysyłam…" : "Odstępuję od umowy"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}
