import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { ETYKIETY_PLATNOSCI, HistoriaPortfela, OdznakaFaktury } from "@/components/panel/portfel/Wspolne";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { wymagajRoli } from "@/lib/sesja";
import { saldo } from "@/lib/portfel/ksiega";
import { niedostepneDoladowanie, wczytajPortfel } from "@/lib/portfel/serwer";
import { trybDemo } from "@/lib/portfel/tryb";
import { cenaZapytania, niskieSaldo, stacNaZapytanie, zlote } from "@/lib/portfel/ustawienia";
import { doladuj } from "./akcje";

export const dynamic = "force-dynamic";

export default async function PortfelInstalatora({ searchParams }: { searchParams: Promise<{ doladowano?: string }> }) {
  const sesja = await wymagajRoli("instalator", "admin");
  const naglowek = <TytulPanelu tytul="Portfel" opis="Przedpłata na opłaty za umówione spotkania (potwierdzone przez klienta). Przyjęcie zapytania jest bezpłatne. Gdy klient zaprzeczy spotkaniu albo zgłoszenie niepoprawnego zapytania zostanie uznane, opłata wraca do portfela po weryfikacji przez nadzór." />;
  if (!bazaDostepna()) return <>{naglowek}<KomunikatDemo>Portfel wymaga bazy danych (DATABASE_URL).</KomunikatDemo></>;
  const id = sesja.instalatorId;
  if (!id) return <>{naglowek}<KomunikatDemo>To konto nie jest przypisane do firmy instalatorskiej.</KomunikatDemo></>;
  const { doladowano } = await searchParams;
  const demo = trybDemo();
  const [u, inst, s, sWszystko, brakDoladowania, wpisy, platnosci, faktury] = await Promise.all([
    wczytajPortfel(), db().instalator.findUnique({ where: { id }, select: { cenaZapytaniaGrosze: true } }), saldo(db(), id, demo), saldo(db(), id, true), niedostepneDoladowanie(),
    db().wpisPortfela.findMany({ where: { instalatorId: id }, orderBy: { utworzono: "desc" }, take: 200 }),
    db().platnoscPortfela.findMany({ where: { instalatorId: id }, orderBy: { utworzono: "desc" }, take: 20 }),
    // Instalator widzi faktury wystawione (robocze są wewnętrzne).
    db().faktura.findMany({ where: { instalatorId: id, status: { not: "ROBOCZA" } }, orderBy: { utworzono: "desc" }, take: 50 }),
  ]);
  const cena = cenaZapytania(u, inst?.cenaZapytaniaGrosze);
  const srodkiTestowe = sWszystko - s; // poza DEMO_MODE: środki z płatności testowych, które nie pokrywają opłat
  return (
    <>
      {naglowek}
      {doladowano && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{demo ? "Płatność testowa potwierdzona – środki demo dopisane do portfela." : "Płatność testowa potwierdzona – środki testowe (demo) zapisane osobno; nie pokrywają opłat za umówione spotkania."}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="karta p-5">
          <p className="text-sm text-pomocniczy">Saldo</p>
          <p className={`text-3xl font-bold ${s < 0n ? "text-red-700" : ""}`}>{zlote(s)}</p>
          {demo && <Odznaka rodzaj="weryfikacja">demo</Odznaka>}
          {!demo && srodkiTestowe !== 0n && <p className="mt-1 text-sm text-pomocniczy">Środki testowe (demo): {zlote(srodkiTestowe)} – nie pokrywają opłat za umówione spotkania.</p>}
          <div className="mt-2 flex flex-wrap gap-1">
            {niskieSaldo(u, s) && <Odznaka rodzaj="weryfikacja">niskie saldo – doładuj portfel</Odznaka>}
            {!stacNaZapytanie(u, inst?.cenaZapytaniaGrosze, s) && <Odznaka rodzaj="blad">brak środków – nowe zapytania trafiają do innych firm</Odznaka>}
          </div>
        </div>
        <div className="karta p-5">
          <p className="text-sm text-pomocniczy">Cena za umówione spotkanie</p>
          <p className="text-3xl font-bold">{u.wlaczony ? zlote(cena) : "rozliczenia wyłączone"}</p>
          <p className="mt-1 text-sm text-pomocniczy">{cena == null ? "Cena do ustalenia – przyjęcie zapytania nie pobiera opłaty." : "Pobierana automatycznie przy przyjęciu zapytania."}</p>
        </div>
      </div>

      <Sekcja tytul="Doładuj portfel" opis={brakDoladowania ?? "Tryb testowy: atrapa operatora płatności, bez pobierania prawdziwych pieniędzy."}>
        {brakDoladowania ? <p className="karta p-5 text-sm text-pomocniczy">{brakDoladowania}</p> : <FormularzAkcji akcja={doladuj} przycisk="Przejdź do płatności testowej" className="karta flex flex-wrap items-end gap-3 p-5">
          <div><label className="etykieta" htmlFor="kwota">Kwota (zł)</label><input id="kwota" name="kwota" inputMode="decimal" className="pole" placeholder="np. 100" required /></div>
          <Odznaka rodzaj="weryfikacja">płatność testowa</Odznaka>
        </FormularzAkcji>}
      </Sekcja>

      <Sekcja tytul="Historia operacji">
        <HistoriaPortfela wpisy={wpisy} />
      </Sekcja>

      {platnosci.length > 0 && (
        <Sekcja tytul="Płatności">
          <ul className="karta divide-y divide-ramka text-sm">
            {platnosci.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span>{dataGodzina(p.utworzono)} · <strong>{zlote(p.kwotaGrosze)}</strong> · {ETYKIETY_PLATNOSCI[p.status]} {p.testowa && <Odznaka rodzaj="weryfikacja">testowa · demo</Odznaka>}</span>
                {p.status === "OCZEKUJE" && <a className="link" href={`/instalator/portfel/platnosc/${p.id}`}>Dokończ płatność</a>}
              </li>
            ))}
          </ul>
        </Sekcja>
      )}

      <Sekcja tytul="Faktury">
        {!faktury.length ? <p className="karta p-5 text-sm text-pomocniczy">Brak wystawionych faktur.</p> : (
          <ul className="karta divide-y divide-ramka text-sm">
            {faktury.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span><strong>{f.numer}</strong> · {zlote(f.bruttoGrosze)} brutto <OdznakaFaktury status={f.status} />{f.numerKsef && <span className="block text-xs text-pomocniczy">KSeF: {f.numerKsef}</span>}</span>
                <a className="link" href={`/api/faktury/${f.id}/pdf`}>Pobierz PDF</a>
              </li>
            ))}
          </ul>
        )}
      </Sekcja>
    </>
  );
}
