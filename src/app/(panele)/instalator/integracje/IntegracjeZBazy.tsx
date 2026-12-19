"use client";

import { useActionState } from "react";
import { testujWebhook, uniewaznijKlucz, utworzKluczApi, zapiszWebhook, type StanIntegracji } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

function Wynik({ s }: { s?: StanIntegracji }) {
  if (!s) return null;
  return (
    <div className="mt-3 space-y-2 text-sm" role="status">
      {s.ok && <p className="font-semibold text-dotacja">{s.ok}</p>}
      {s.blad && <p className="font-semibold text-red-700">{s.blad}</p>}
      {s.sekretJednorazowo && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="font-semibold">Sekret HMAC (pokazujemy tylko raz):</p>
          <code className="mt-1 block break-all">{s.sekretJednorazowo}</code>
        </div>
      )}
      {s.kluczJednorazowo && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="font-semibold">Klucz API (pokazujemy tylko raz):</p>
          <code className="mt-1 block break-all">{s.kluczJednorazowo}</code>
        </div>
      )}
    </div>
  );
}

export function IntegracjeZBazy({ url, maSekret, klucze }: { url: string; maSekret: boolean; klucze: { id: string; prefiks: string; utworzono: string; ostatnieUzycie: string | null }[] }) {
  const [sZ, zapisz, zapisuje] = useActionState(zapiszWebhook, undefined);
  const [sT, testuj, testuje] = useActionState(testujWebhook, undefined);
  const [sK, utworz, tworzy] = useActionState(utworzKluczApi, undefined);
  return (
    <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
      <section className="karta p-5">
        <h2 className="text-lg">Webhook</h2>
        <p className="mt-1 text-sm text-pomocniczy">Zapytania wysyłamy metodą POST na ten adres, z podpisem HMAC-SHA256.</p>
        <FormularzBezResetu action={zapisz} stan={sZ} className="mt-4 space-y-3">
          <div><label htmlFor="url" className="etykieta">Adres URL (https)</label><input id="url" name="url" type="url" className="pole" defaultValue={url} required placeholder="https://twoja-strona.pl/piecomat" /></div>
          {maSekret && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="nowySekret" value="tak" className="h-5 w-5" /> Wygeneruj nowy sekret (stary przestanie działać)</label>}
          <button className="przycisk" disabled={zapisuje}>{zapisuje ? "Zapisywanie…" : "Zapisz webhook"}</button>
        </FormularzBezResetu>
        <Wynik s={sZ} />
        <FormularzBezResetu action={testuj} stan={sT} className="mt-4 border-t border-ramka pt-4">
          <button className="przycisk-drugi" disabled={testuje || !url}>{testuje ? "Wysyłam…" : "Test połączenia"}</button>
          <p className="mt-2 text-xs text-pomocniczy">Wysyła zapytanie testowe PCM-TEST-00000 z prawdziwym podpisem.</p>
        </FormularzBezResetu>
        <Wynik s={sT} />
      </section>
      <section className="karta p-5">
        <h2 className="text-lg">Klucze API</h2>
        <p className="mt-1 text-sm text-pomocniczy">Do zwrotu statusów: <code>PATCH /api/v1/zapytania/&#123;numer&#125;/status</code> z nagłówkiem <code>Authorization: Bearer &lt;klucz&gt;</code>.</p>
        <ul className="mt-4 space-y-2 text-sm">
          {klucze.length === 0 && <li className="text-pomocniczy">Brak aktywnych kluczy.</li>}
          {klucze.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 rounded-xl border border-popiol px-3 py-2">
              <span><code>pcm_{k.prefiks}_…</code><span className="block text-xs text-pomocniczy">utworzony {k.utworzono}{k.ostatnieUzycie ? ` · użyty ${k.ostatnieUzycie}` : " · nieużywany"}</span></span>
              <button type="button" className="link text-sm" onClick={() => uniewaznijKlucz(k.id)}>unieważnij</button>
            </li>
          ))}
        </ul>
        <FormularzBezResetu action={utworz} stan={sK} className="mt-4"><button className="przycisk-drugi" disabled={tworzy}>Utwórz klucz API</button></FormularzBezResetu>
        <Wynik s={sK} />
      </section>
    </div>
  );
}
