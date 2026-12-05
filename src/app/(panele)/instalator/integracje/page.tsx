import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka, Demo } from "@/components/ui/Odznaka";
import { FormularzDemo, PrzyciskDemo } from "@/components/panel/instalator/FormularzDemo";
import { pobierzSesje } from "@/lib/sesja";
import { instalator, zapytania } from "@/lib/demo/operacje";
import { dataGodzina } from "@/lib/format";
import { bazaDostepna, db } from "@/lib/db";
import { IntegracjeZBazy } from "./IntegracjeZBazy";

const payload = `{
  "numer": "PCM-2026-00118",
  "utworzono": "2026-12-05T10:30:00Z",
  "klient": { "imie": "Anna", "telefon": "+48 600 000 101", "email": "anna@example.com" },
  "lokalizacja": { "kod_pocztowy": "32-020", "wojewodztwo": "małopolskie", "powiat": "wielicki", "gmina": "Wieliczka" },
  "dom": { "metraz": 140, "rok_budowy": "1996–2008" },
  "wynik_doboru": { "kategoria": "kociol-pellet", "zapotrzebowanie_kw": 12.6, "wersja": "srednia" },
  "zestaw": { "produkt": "demotherm-pellet-16" },
  "bom": [{ "nazwa": "...", "ilosc": 1, "jednostka": "szt.", "cena_brutto": null }],
  "wycena": { "brutto": 31180, "waluta": "PLN" },
  "cennik": "cennik instalatora",
  "zgody": { "kontakt": true, "przetwarzanie": true },
  "zrodlo": "google / cpc"
}`;

const statusy = { dostarczone: ["ok", "dostarczone"], blad: ["blad", "błąd"], ponawiane: ["weryfikacja", "ponawiane"], w_kolejce: ["neutralna", "w kolejce"], mail_awaryjny: ["weryfikacja", "e-mail awaryjny"] } as const;

export default async function Integracje() {
  const sesja = await pobierzSesje();
  const id = sesja?.instalatorId ?? "i1";
  const f = instalator(id);
  const logi = zapytania.filter((z) => z.instalatorId === id).flatMap((z) => z.dostarczenia.map((d) => ({ ...d, numer: z.numer }))).sort((a, b) => b.kiedy.localeCompare(a.kiedy));
  return (
    <>
      <TytulPanelu tytul="Integracje" opis={`Sposób odbioru zapytań. Obecnie: ${f?.odbior ?? "brak"}.`} akcje={bazaDostepna() ? undefined : <Demo />} />
      {bazaDostepna() ? await (async () => {
        const pol = await db().polaczenieCrm.findFirst({ where: { instalatorId: id, rodzaj: "webhook" } });
        const klucze = await db().kluczApi.findMany({ where: { instalatorId: id, uniewazniony: null }, orderBy: { utworzono: "desc" } });
        return <IntegracjeZBazy url={(pol?.konfiguracja as { url?: string } | null)?.url ?? ""} maSekret={!!pol?.sekret} klucze={klucze.map((k) => ({ id: k.id, prefiks: k.prefiks, utworzono: dataGodzina(k.utworzono), ostatnieUzycie: k.ostatnieUzycie ? dataGodzina(k.ostatnieUzycie) : null }))} />;
      })() : (
      <div className="grid gap-6 lg:grid-cols-3">
        <FormularzDemo przycisk="Zapisz webhook" className="karta p-5">
          <h2 className="mb-3 text-lg">Webhook</h2>
          <label className="etykieta" htmlFor="url">Adres URL</label>
          <input id="url" className="pole" type="url" defaultValue="https://crm.example.com/hooks/piecomat" />
          <label className="etykieta mt-3" htmlFor="sekret">Sekret HMAC</label>
          <input id="sekret" className="pole" type="password" readOnly value="••••••••••••••••" />
        </FormularzDemo>
        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Test połączenia</h2>
          <p className="mb-3 text-sm text-pomocniczy">Wysyła przykładowe zdarzenie na adres webhooka.</p>
          <PrzyciskDemo etykieta="Test połączenia" wynik="Wynik testu (mock): HTTP 200, 640 ms. Nic nie zostało wysłane." />
        </section>
        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Inne sposoby odbioru</h2>
          <ul className="space-y-3 text-sm">
            <li><strong>Nasz CRM</strong> – zapytania w panelu Piecomatu (ta skrzynka).</li>
            <li><strong>E-mail</strong> – powiadomienie z linkiem do zapytania, także jako kanał awaryjny.</li>
          </ul>
        </section>
      </div>
      )}

      <section className="karta mt-6 p-5">
        <h2 className="mb-3 text-lg">Dokumentacja API (skrót)</h2>
        <p className="mb-2 text-sm">Każde zapytanie wysyłamy metodą POST z nagłówkami:</p>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
          <li><code>X-Piecomat-Signature</code> – podpis HMAC-SHA256 treści żądania (sekretem webhooka),</li>
          <li><code>X-Piecomat-Idempotency-Key</code> – unikalny klucz zdarzenia; ponowienia mają ten sam klucz.</li>
        </ul>
        <p className="mb-2 text-sm font-semibold">Przykładowy payload leada</p>
        <pre className="overflow-x-auto rounded-xl bg-granat p-4 text-xs text-biel"><code>{payload}</code></pre>
        <p className="mt-4 mb-2 text-sm font-semibold">Zwrot statusów</p>
        <pre className="overflow-x-auto rounded-xl bg-granat p-4 text-xs text-biel"><code>{`PATCH /api/v1/zapytania/{numer}/status\n{ "status": "oferta" }`}</code></pre>
        <p className="mt-2 text-sm text-pomocniczy">Przykład pokazowy – dane nie są prawdziwe.</p>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg">Log dostarczeń</h2>
        <div className="karta relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-ramka bg-biel/60 text-xs tracking-wide text-pomocniczy uppercase"><tr><th className="px-4 py-3">Zapytanie</th><th className="px-4 py-3">Kanał</th><th className="px-4 py-3">Kiedy</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Czas</th><th className="px-4 py-3">Próba</th></tr></thead>
            <tbody className="divide-y divide-ramka">
              {logi.map((l, i) => (
                <tr key={i}><td className="px-4 py-3 font-semibold">{l.numer}</td><td className="px-4 py-3">{l.kanal}</td><td className="px-4 py-3">{dataGodzina(l.kiedy)}</td>
                  <td className="px-4 py-3"><Odznaka rodzaj={statusy[l.status][0]}>{statusy[l.status][1]}</Odznaka></td>
                  <td className="px-4 py-3">{l.ms != null ? `${l.ms} ms` : "—"}</td><td className="px-4 py-3">{l.proba}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
