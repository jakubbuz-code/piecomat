import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { KLUCZ_RETENCJI, wczytajRetencje, zadaniaKlientow, zapytaniaOsoby } from "@/lib/rodo/serwer";
import { ETYKIETY_STATUSU } from "@/lib/zapytania/przejscia";
import { Retencja, UsunDane } from "./Formularze";

export const dynamic = "force-dynamic";

export default async function Rodo({ searchParams }: { searchParams: Promise<{ q?: string; usunieto?: string; odbiorcy?: string }> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <><TytulPanelu tytul="RODO" /><p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p></>;
  const { q = "", usunieto, odbiorcy } = await searchParams;
  const [lista, u, wpis] = await Promise.all([q ? zapytaniaOsoby(q) : Promise.resolve([]), wczytajRetencje(), db().konfiguracja.findUnique({ where: { klucz: KLUCZ_RETENCJI } })]);
  const aktywne = lista.filter((z) => !z.zanonimizowano);
  // Żądania usunięcia zgłoszone przez klientów ze strefy klienta (faza D) – do realizacji przez nadzór.
  const { zadania, zZadan } = await zadaniaKlientow();
  return (
    <>
      <TytulPanelu tytul="RODO" opis="Żądania osób (dostęp do danych, usunięcie) i okresy przechowywania." />
      {usunieto && (
        <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Zanonimizowano: {usunieto.slice(0, 300)}.{odbiorcy ? ` Dane wcześniej trafiły do instalatorów (${odbiorcy.slice(0, 200)}) – poinformuj ich o żądaniu usunięcia.` : ""}
        </p>
      )}
      {zadania.length > 0 && (
        <Sekcja tytul="Żądania usunięcia ze strefy klienta (90 dni)" opis="Klient kliknął „Usuń moje dane” w strefie klienta. Zweryfikuj żądanie (link mógł zostać przekazany) i zrealizuj je poniżej, wyszukując osobę.">
          <Tabela naglowki={["Data", "Zapytanie", "Stan"]}>
            {zadania.map((x) => { const zz = zZadan.find((q) => q.id === x.obiektId); return (
              <tr key={x.id}><td className="px-4 py-3">{dataGodzina(x.kiedy)}</td><td className="px-4 py-3 font-semibold">{zz?.numer ?? "—"}</td><td className="px-4 py-3">{zz?.zanonimizowano ? <Odznaka rodzaj="ok">zrealizowane</Odznaka> : <Odznaka rodzaj="weryfikacja">do realizacji</Odznaka>}</td></tr>
            ); })}
          </Tabela>
        </Sekcja>
      )}
      <Sekcja tytul="Żądanie osoby" opis="Znajdź zapytania po numerze telefonu albo adresie e-mail.">
        <form className="karta flex flex-wrap items-end gap-3 p-5" method="get">
          <div className="min-w-0 flex-1"><label className="etykieta" htmlFor="q">Telefon albo e-mail</label><input id="q" name="q" className="pole" defaultValue={q} required /></div>
          <button className="przycisk">Szukaj</button>
        </form>
        {q && (
          <div className="mt-4 space-y-4">
            <Tabela naglowki={["Numer", "Data", "Status", "Imię", "Instalator", "Dane"]}>
              {lista.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak zapytań dla tych danych.</td></tr>}
              {lista.map((z) => (
                <tr key={z.id}>
                  <td className="px-4 py-3 font-semibold">{z.numer}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
                  <td className="px-4 py-3">{ETYKIETY_STATUSU[z.status]}</td>
                  <td className="px-4 py-3">{z.imie}</td>
                  <td className="px-4 py-3">{z.instalator?.nazwa ?? "—"}</td>
                  <td className="px-4 py-3">{z.zanonimizowano ? <Odznaka rodzaj="neutralna">zanonimizowane</Odznaka> : <Odznaka rodzaj="weryfikacja">dane osobowe</Odznaka>}</td>
                </tr>
              ))}
            </Tabela>
            {lista.length > 0 && (
              <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
                <form method="post" action="/api/panel/rodo/eksport" className="karta space-y-3 p-5">
                  <h3 className="text-base">Dostęp do danych (art. 15)</h3>
                  <p className="text-sm text-pomocniczy">Plik JSON z danymi, zgodami i listą odbiorców danych. Eksport trafia do logu audytu.</p>
                  <input type="hidden" name="q" value={q} />
                  <button className="przycisk-drugi">Pobierz dane osoby</button>
                </form>
                <div className="karta space-y-3 p-5">
                  <h3 className="text-base">Usunięcie danych (art. 17)</h3>
                  {aktywne.length ? <UsunDane q={q} ile={aktywne.length} /> : <p className="text-sm text-pomocniczy">Dane tej osoby są już zanonimizowane.</p>}
                </div>
              </div>
            )}
          </div>
        )}
      </Sekcja>
      <Sekcja tytul="Okresy przechowywania" opis="Po upływie okresu dane klienta są anonimizowane, a logi usuwane automatycznie.">
        <Retencja u={u} zatwierdzil={wpis?.zatwierdzil ?? null} />
      </Sekcja>
    </>
  );
}
