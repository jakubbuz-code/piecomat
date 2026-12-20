import Link from "next/link";
import { etykietaKategorii, etykietaWersji } from "@/lib/etykiety";
import { db } from "@/lib/db";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { dataGodzina, kwota } from "@/lib/format";
import { TabelaPotwierdzen } from "@/components/panel/nadzor/PotwierdzeniaKlientow";

const kolor = { DOSTARCZONE: "ok", MAIL_AWARYJNY: "blad", BLAD: "blad", PONAWIANE: "weryfikacja", W_KOLEJCE: "neutralna" } as const;
const etykieta = (s: string) => s.toLowerCase().replaceAll("_", " ");

/** Wartość z JSON (dane domu, źródło, ryzyko) jako krótki tekst; brak = „brak danych”. */
function tekst(v: unknown): string {
  if (v == null || v === "") return "brak danych";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function ListaJson({ dane }: { dane: unknown }) {
  if (!dane || typeof dane !== "object" || Array.isArray(dane)) return <p className="text-sm text-pomocniczy">brak danych</p>;
  const wpisy = Object.entries(dane as Record<string, unknown>);
  if (wpisy.length === 0) return <p className="text-sm text-pomocniczy">brak danych</p>;
  return (
    <dl className="grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-1 text-sm">
      {wpisy.map(([k, v]) => <div key={k} className="contents"><dt className="text-pomocniczy">{k}</dt><dd className="break-words">{tekst(v)}</dd></div>)}
    </dl>
  );
}

/** Szczegóły zapytania z bazy dla nadzoru (sekcja 13): pełne dane, zgody z wersją treści, przydziały, log dostarczenia, pliki. */
export async function SzczegolyZapytaniaZBazy({ numer }: { numer: string }) {
  const z = await db().zapytanie.findUnique({
    where: { numer },
    include: {
      instalator: true, zgody: { orderBy: { kiedy: "asc" } }, dostarczenia: { orderBy: { kiedy: "asc" } },
      przydzialy: { orderBy: { przydzielono: "asc" }, include: { instalator: { select: { nazwa: true } } } },
      pliki: { orderBy: { utworzono: "asc" } }, zgloszenie: true,
    },
  });
  if (!z) return null;
  const potwierdzenia = await db().potwierdzenieKlienta.findMany({ where: { zapytanieId: z.id }, orderBy: { wyslano: "asc" }, include: { wynikKontaktu: { select: { instalator: { select: { nazwa: true } } } } } });
  const teraz = new Date();
  const log = await db().logAudytu.findMany({ where: { obiekt: "Zapytanie", obiektId: { in: [z.id, z.numer] } }, orderBy: { kiedy: "desc" }, take: 30 });
  const wynik = (z.wynikDoboru ?? null) as { mocKw?: number | null; doWeryfikacji?: boolean; powodyWeryfikacji?: string[] } | null;
  const wycena = (z.wycena ?? null) as { suma?: number | null; cennik?: string } | null;
  const bom = Array.isArray(z.bom) ? (z.bom as { nazwa?: string; ilosc?: number; jednostka?: string; cena?: number | null }[]) : [];
  return (
    <>
      <Link href="/panel/zapytania" className="link text-sm">← Wszystkie zapytania</Link>
      <div className="mt-3">
        <TytulPanelu tytul={z.numer} opis={`Utworzono ${dataGodzina(z.utworzono)}`} akcje={<div className="flex items-center gap-2"><Odznaka>{etykieta(z.status)}</Odznaka>{z.demo && <Demo />}</div>} />
      </div>
      {z.zanonimizowano && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Dane osobowe zanonimizowane {dataGodzina(z.zanonimizowano)} (RODO).</p>}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="karta p-5">
          <h2 className="text-lg">Klient i lokalizacja</h2>
          <dl className="mt-3 grid grid-cols-[150px_1fr] gap-y-2 text-sm">
            <dt className="text-pomocniczy">Klient</dt><dd>{z.imie}, {z.telefon}{z.email ? `, ${z.email}` : ""}</dd>
            <dt className="text-pomocniczy">Kod pocztowy</dt><dd>{z.kodPocztowy}</dd>
            <dt className="text-pomocniczy">Region</dt><dd>{z.wojewodztwo ?? "nieznane"}, powiat {z.powiat ?? "nieznany"}{!z.wojewodztwo && " – kod spoza słownika (do weryfikacji)"}</dd>
            <dt className="text-pomocniczy">Termin inwestycji</dt><dd>{z.termin ?? "brak danych"}</dd>
            <dt className="text-pomocniczy">Instalator</dt><dd>{z.instalator ? <Link className="link" href={`/panel/instalatorzy/${z.instalator.id}`}>{z.instalator.nazwa}</Link> : "kolejka ręczna"}</dd>
            <dt className="text-pomocniczy">Weryfikacja konfiguracji</dt><dd>{etykieta(z.konfiguracjaStatus)}{z.konfiguracjaUwagi ? ` – ${z.konfiguracjaUwagi}` : ""}</dd>
          </dl>
        </section>
        <section className="karta p-5">
          <h2 className="text-lg">Wynik doboru i wycena</h2>
          <dl className="mt-3 grid grid-cols-[150px_1fr] gap-y-2 text-sm">
            <dt className="text-pomocniczy">Kategoria</dt><dd>{etykietaKategorii(z.kategoria)}</dd>
            <dt className="text-pomocniczy">Produkt / wersja</dt><dd>{z.produktSlug ? <Link className="link" href={`/produkty/${z.produktSlug}`}>{z.produktSlug}</Link> : "brak"}{z.wersja ? ` · ${etykietaWersji(z.wersja)}` : ""}</dd>
            <dt className="text-pomocniczy">Zapotrzebowanie</dt><dd>{wynik?.mocKw != null ? `${wynik.mocKw} kW` : "do weryfikacji"}</dd>
            <dt className="text-pomocniczy">Wycena</dt><dd>{kwota(wycena?.suma ?? null)}{wycena?.cennik ? ` (${wycena.cennik})` : ""}</dd>
          </dl>
          {wynik?.powodyWeryfikacji?.length ? <ul className="mt-3 list-disc pl-5 text-xs text-amber-900">{wynik.powodyWeryfikacji.map((p) => <li key={p}>{p}</li>)}</ul> : null}
        </section>
      </div>
      <Sekcja tytul="Dane domu"><div className="karta p-5"><ListaJson dane={z.daneDomu} /></div></Sekcja>
      {bom.length > 0 && (
        <Sekcja tytul="Lista materiałów (BOM)">
          <Tabela naglowki={["Pozycja", "Ilość", "Cena"]}>
            {bom.map((b, i) => <tr key={i}><td className="px-4 py-3">{b.nazwa ?? "—"}</td><td className="px-4 py-3">{b.ilosc ?? "—"} {b.jednostka ?? ""}</td><td className="px-4 py-3">{kwota(b.cena ?? null)}</td></tr>)}
          </Tabela>
        </Sekcja>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Sekcja tytul="Źródło ruchu"><div className="karta p-5"><ListaJson dane={z.zrodlo} /></div></Sekcja>
        <Sekcja tytul="Ocena ryzyka (antyspam)"><div className="karta p-5"><ListaJson dane={z.ryzyko} /></div></Sekcja>
      </div>
      <Sekcja tytul={`Zgody (${z.zgody.length})`} opis="Log zgód: wersja treści, data i godzina, IP, formularz (sekcja 17).">
        <Tabela naglowki={["Zgoda", "Udzielona", "Wersja treści", "Kiedy", "IP", "Formularz"]}>
          {z.zgody.map((g) => (
            <tr key={g.id}>
              <td className="px-4 py-3">{etykieta(g.rodzaj)}</td>
              <td className="px-4 py-3">{g.udzielona ? <Odznaka rodzaj="ok">tak</Odznaka> : "nie"}</td>
              <td className="px-4 py-3">{g.wersjaTresci}</td>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(g.kiedy)}</td>
              <td className="px-4 py-3">{g.ip ?? "—"}</td>
              <td className="px-4 py-3">{g.formularz}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Przydziały">
        <Tabela naglowki={["Instalator", "Przydzielono", "Termin przyjęcia", "Wynik"]}>
          {z.przydzialy.length === 0 && <tr><td colSpan={4} className="px-4 py-4 text-pomocniczy">Brak przydziałów – zapytanie w kolejce ręcznej. <Link className="link" href="/panel/przydzialy">Przydziel</Link></td></tr>}
          {z.przydzialy.map((p) => (
            <tr key={p.id}><td className="px-4 py-3">{p.instalator.nazwa}</td><td className="px-4 py-3">{dataGodzina(p.przydzielono)}</td><td className="px-4 py-3">{p.termin ? dataGodzina(p.termin) : "—"}</td><td className="px-4 py-3">{etykieta(p.wynik)}</td></tr>
          ))}
        </Tabela>
      </Sekcja>
      {potwierdzenia.length > 0 && (
        <Sekcja tytul="Potwierdzenia klienta" opis="Odpowiedzi klienta na pytania po oznaczeniu wyniku kontaktu przez firmę.">
          <TabelaPotwierdzen teraz={teraz} zZapytaniem={false} lista={potwierdzenia.map((p) => ({ ...p, firma: p.wynikKontaktu.instalator.nazwa }))} />
        </Sekcja>
      )}
      <Sekcja tytul="Log dostarczenia">
        <Tabela naglowki={["Kanał", "Status", "Próby", "Czas", "Kiedy", "Odpowiedź"]}>
          {z.dostarczenia.map((d) => (
            <tr key={d.id}>
              <td className="px-4 py-3 font-semibold">{d.kanal}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={kolor[d.status]}>{etykieta(d.status)}</Odznaka></td>
              <td className="px-4 py-3">{d.proby}</td>
              <td className="px-4 py-3">{d.czasMs != null ? `${d.czasMs} ms` : "—"}</td>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(d.kiedy)}</td>
              <td className="max-w-xs truncate px-4 py-3 text-xs" title={d.odpowiedz ?? undefined}>{d.odpowiedz ?? "—"}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul={`Pliki klienta (${z.pliki.length})`}>
        <Tabela naglowki={["Plik", "Typ", "Status", "Przesłano"]}>
          {z.pliki.map((p) => (
            <tr key={p.id}><td className="px-4 py-3">{p.usunieto ? `${p.nazwa} (usunięty)` : <a className="link" href={`/api/pliki/${p.id}`}>{p.nazwa}</a>}</td><td className="px-4 py-3">{p.typ}</td><td className="px-4 py-3">{etykieta(p.status)}</td><td className="px-4 py-3">{dataGodzina(p.utworzono)}</td></tr>
          ))}
        </Tabela>
      </Sekcja>
      {z.zgloszenie && <Sekcja tytul="Zgłoszenie niepoprawnego zapytania"><p className="karta p-5 text-sm">Status: {etykieta(z.zgloszenie.status)}. <Link className="link" href="/panel/zgloszenia">Rozpatrz</Link></p></Sekcja>}
      <Sekcja tytul="Historia zmian">
        <Tabela naglowki={["Kiedy", "Akcja", "Kto"]}>
          {log.length === 0 && <tr><td colSpan={3} className="px-4 py-4 text-pomocniczy">Brak wpisów.</td></tr>}
          {log.map((l) => <tr key={l.id}><td className="px-4 py-3 whitespace-nowrap">{dataGodzina(l.kiedy)}</td><td className="px-4 py-3">{l.akcja}</td><td className="px-4 py-3">{String((l.zmiany as { kto?: string } | null)?.kto ?? "—")}</td></tr>)}
        </Tabela>
      </Sekcja>
    </>
  );
}
