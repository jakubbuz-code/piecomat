import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { ETYKIETY_PLATNOSCI, HistoriaPortfela, OdznakaFaktury } from "@/components/panel/portfel/Wspolne";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { wymagajRoli } from "@/lib/sesja";
import { saldo } from "@/lib/portfel/ksiega";
import { wczytajFaktury, wczytajPortfel } from "@/lib/portfel/serwer";
import { cenaZapytania, doPola, niskieSaldo, zlote } from "@/lib/portfel/ustawienia";
import { cenaFirmy, fakturaRobocza, korekta } from "../akcje";

export const dynamic = "force-dynamic";

export default async function PortfelFirmy({ params }: { params: Promise<{ instalatorId: string }> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <KomunikatDemo>Portfel wymaga bazy danych.</KomunikatDemo>;
  const { instalatorId } = await params;
  const i = await db().instalator.findUnique({ where: { id: instalatorId } });
  if (!i) notFound();
  const [u, fu, s, wpisy, platnosci] = await Promise.all([
    wczytajPortfel(), wczytajFaktury(), saldo(db(), i.id),
    db().wpisPortfela.findMany({ where: { instalatorId: i.id }, orderBy: { utworzono: "desc" }, take: 200 }),
    db().platnoscPortfela.findMany({ where: { instalatorId: i.id }, orderBy: { utworzono: "desc" }, take: 50, include: { faktura: true } }),
  ]);
  return (
    <>
      <TytulPanelu tytul={`Portfel: ${i.nazwa}`} opis={`NIP ${i.nip}`} akcje={i.demo ? <Demo /> : undefined} />
      <p className="mb-4"><Link className="link" href="/panel/portfel">← Wszystkie salda</Link></p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="karta p-5"><p className="text-sm text-pomocniczy">Saldo</p><p className={`text-2xl font-bold ${s < 0n ? "text-red-700" : ""}`}>{zlote(s)}</p>
          {niskieSaldo(u, s) && <Odznaka rodzaj="weryfikacja">niskie saldo</Odznaka>}</div>
        <div className="karta p-5"><p className="text-sm text-pomocniczy">Cena za umówione spotkanie dla firmy</p><p className="text-2xl font-bold">{u.wlaczony ? zlote(cenaZapytania(u, i.cenaZapytaniaGrosze)) : "wyłączone"}</p></div>
        <div className="karta p-5"><p className="text-sm text-pomocniczy">Liczba operacji</p><p className="text-2xl font-bold">{wpisy.length}</p></div>
      </div>

      <Sekcja tytul="Korekta salda" opis="Nowy wpis w księdze (wpisów nie można zmieniać ani usuwać). Kwota ujemna = obciążenie. Uzasadnienie trafia do historii i dziennika audytu.">
        <FormularzAkcji akcja={korekta.bind(null, i.id, randomUUID())} przycisk="Zapisz korektę" className="karta space-y-3 p-5">
          <div className="grid gap-4 sm:grid-cols-[200px_1fr] [&>*]:min-w-0">
            <div><label className="etykieta" htmlFor="kwota">Kwota (zł)</label><input id="kwota" name="kwota" inputMode="decimal" className="pole" placeholder="np. -12,50" required /></div>
            <div><label className="etykieta" htmlFor="uzasadnienie">Uzasadnienie</label><input id="uzasadnienie" name="uzasadnienie" className="pole" minLength={5} maxLength={500} required /></div>
          </div>
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul="Cena za umówione spotkanie dla tej firmy" opis="Nadpisuje cenę ogólną. Puste pole = cena ogólna z ustawień.">
        <FormularzAkcji akcja={cenaFirmy.bind(null, i.id)} przycisk="Zapisz cenę firmy" className="karta flex flex-wrap items-end gap-3 p-5">
          <div><label className="etykieta" htmlFor="cenaFirmy">Cena za umówione spotkanie (zł)</label><input id="cenaFirmy" name="cena" inputMode="decimal" className="pole" defaultValue={doPola(i.cenaZapytaniaGrosze)} placeholder="cena ogólna" /></div>
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul="Historia operacji">
        <HistoriaPortfela wpisy={wpisy} pokazKto />
      </Sekcja>

      <Sekcja tytul="Doładowania (płatności)" opis={fu.stawkaVatProc == null ? "Fakturowanie wyłączone: stawka VAT do ustalenia." : "Do opłaconego doładowania można utworzyć fakturę roboczą."}>
        {!platnosci.length ? <p className="karta p-5 text-sm text-pomocniczy">Brak płatności.</p> : (
          <ul className="space-y-2">
            {platnosci.map((p) => (
              <li key={p.id} className="karta flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span><strong>{zlote(p.kwotaGrosze)}</strong> · {dataGodzina(p.utworzono)} · {ETYKIETY_PLATNOSCI[p.status]} {p.testowa && <Odznaka rodzaj="weryfikacja">płatność testowa</Odznaka>}</span>
                {p.faktura ? <span className="flex items-center gap-2"><OdznakaFaktury status={p.faktura.status} /> <Link className="link" href="/panel/portfel/faktury">{p.faktura.numer ?? "faktura robocza"}</Link></span>
                  : p.status === "OPLACONA" && fu.stawkaVatProc != null ? <FormularzAkcji akcja={fakturaRobocza.bind(null, p.id, i.id)} przycisk="Utwórz fakturę roboczą" drugi className="" /> : null}
              </li>
            ))}
          </ul>
        )}
      </Sekcja>
    </>
  );
}
