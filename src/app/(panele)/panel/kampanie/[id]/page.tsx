import Link from "next/link";
import { notFound } from "next/navigation";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { PolaKampanii } from "@/components/panel/reklamy/PolaKampanii";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { SLOTY, type IdSlotu } from "@/lib/reklamy/sloty";
import { ETYKIETY_KAMPANII, moznaEdytowac } from "@/lib/reklamy/przejscia";
import { raportKampanii } from "@/lib/reklamy/baza";
import { zlote } from "@/lib/portfel/ustawienia";
import { dataPolska } from "@/lib/portfel/faktury";
import { decyzja, edytujKampanie, fakturaKampanii, wgrajKreacje } from "../akcje";

export const dynamic = "force-dynamic";

export default async function Kampania({ params }: { params: Promise<{ id: string }> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <KomunikatDemo>Kampanie wymagają bazy danych.</KomunikatDemo>;
  const { id } = await params;
  const k = await db().kampaniaReklamowa.findUnique({ where: { id }, include: { kreacja: true, faktury: { orderBy: { utworzono: "desc" } } } });
  if (!k) notFound();
  const { dni, suma } = await raportKampanii(db(), k.id);
  const historia = await db().logAudytu.findMany({ where: { obiekt: "KampaniaReklamowa", obiektId: k.id }, orderBy: { kiedy: "desc" }, take: 30 });
  const slot = SLOTY[k.slot as IdSlotu];
  const edycja = moznaEdytowac(k.status);
  const przycisk = (d: Parameters<typeof decyzja>[1], tekst: string, drugi = false) => <FormularzAkcji akcja={decyzja.bind(null, k.id, d)} przycisk={tekst} drugi={drugi} className="" />;
  return (
    <>
      <Link href="/panel/kampanie" className="link mb-3 inline-block text-sm">Kampanie</Link>
      <TytulPanelu tytul={k.nazwa} opis={`${k.reklamodawca} · ${slot?.nazwa ?? k.slot} · ${dataPolska(k.od).iso} – ${dataPolska(k.do).iso}`}
        akcje={<div className="flex items-center gap-2">{k.demo && <Demo />}<Odznaka rodzaj={k.status === "ZAAKCEPTOWANA" ? "ok" : k.status === "ODRZUCONA" ? "blad" : "weryfikacja"}>{ETYKIETY_KAMPANII[k.status]}</Odznaka></div>} />
      {k.powodOdrzucenia && k.status === "ODRZUCONA" && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Powód odrzucenia: {k.powodOdrzucenia}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
        <div className="space-y-6">
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Kreacja <span className="text-sm font-normal text-pomocniczy">({slot ? `${slot.szerokosc}×${slot.wysokosc} px, oznaczenie „${slot.oznaczenie}”` : ""})</span></h2>
            {k.kreacja && !k.kreacja.usunieto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/reklamy/kreacja/${k.id}`} alt={k.tekstAlternatywny ?? k.tytul} className="mb-2 max-h-64 rounded-xl border border-ramka" />
            ) : <p className="mb-2 text-sm text-pomocniczy">Brak kreacji.</p>}
            <p className="text-sm"><strong>{k.tytul}</strong>{k.tekst && ` – ${k.tekst}`}</p>
            <p className="text-sm break-all">Link: <a className="link" href={k.link} rel="noopener noreferrer nofollow" target="_blank">{k.link}</a></p>
            {edycja && (
              <FormularzAkcji akcja={wgrajKreacje.bind(null, k.id)} przycisk="Wgraj kreację" drugi className="mt-4 space-y-2 border-t border-ramka pt-4">
                <label className="etykieta" htmlFor="kreacja">Obraz (JPG, PNG, WebP; typ sprawdzany po zawartości pliku, maks. 4 MB)</label>
                <input id="kreacja" name="kreacja" type="file" accept="image/jpeg,image/png,image/webp" className="pole" required />
              </FormularzAkcji>
            )}
          </section>

          <section className="karta p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">Raport dla reklamodawcy</h2>
              <a className="przycisk-drugi min-h-10 px-4 text-sm" href={`/api/panel/kampanie/${k.id}/raport`}>Eksport CSV</a>
            </div>
            <p className="mb-3 text-sm">Wyświetlenia: <strong>{suma.wyswietlenia}</strong>{k.limitWyswietlen != null && ` / limit ${k.limitWyswietlen} (zmierzonych)`} · Kliknięcia: <strong>{suma.klikniecia}</strong>{suma.wyswietlenia > 0 && ` · CTR ${((suma.klikniecia / suma.wyswietlenia) * 100).toFixed(2).replace(".", ",")}%`}</p>
            <p className="mb-3 text-xs text-pomocniczy">Liczniki są przybliżone: liczone tylko u osób ze zgodą na cookies statystyczne i tylko z naszej strony, z limitem zdarzeń na adres IP – rzeczywista liczba wyświetleń i kliknięć może być wyższa.{k.limitWyswietlen != null && " Limit wyświetleń dotyczy wyświetleń zmierzonych po zgodzie na statystyki – faktycznych wyświetleń może być więcej."} Zapytania przekazane partnerowi: raport ofert dodatkowych.</p>
            <Tabela naglowki={["Dzień", "Wyświetlenia", "Kliknięcia"]}>
              {dni.length === 0 && <tr><td colSpan={3} className="px-4 py-4 text-pomocniczy">Brak danych.</td></tr>}
              {dni.map((d) => <tr key={d.dzien.toISOString()}><td className="px-4 py-2">{d.dzien.toISOString().slice(0, 10)}</td><td className="px-4 py-2">{d.wyswietlenia}</td><td className="px-4 py-2">{d.klikniecia}</td></tr>)}
            </Tabela>
          </section>

          {edycja && (
            <Sekcja tytul="Edycja kampanii">
              <FormularzAkcji akcja={edytujKampanie.bind(null, k.id)} przycisk="Zapisz zmiany" className="karta space-y-4 p-5"><PolaKampanii w={k} /></FormularzAkcji>
            </Sekcja>
          )}
        </div>

        <aside className="space-y-6">
          <section className="karta space-y-3 p-5">
            <h2 className="text-lg">Status i akceptacja</h2>
            {k.zaakceptowal && <p className="text-sm text-pomocniczy">Zaakceptował: {k.zaakceptowal}{k.zaakceptowano ? `, ${dataGodzina(k.zaakceptowano)}` : ""}</p>}
            {(k.status === "SZKIC" || k.status === "ODRZUCONA") && przycisk("zglos", "Zgłoś do akceptacji")}
            {k.status === "DO_AKCEPTACJI" && (<>
              <p className="text-xs text-pomocniczy">Sprawdź kreację, oznaczenie i link. Akceptacja oznacza kreację jako sprawdzoną – dopiero wtedy jest publiczna.</p>
              {przycisk("akceptuj", "Akceptuj")}
              <FormularzAkcji akcja={decyzja.bind(null, k.id, "odrzuc")} przycisk="Odrzuć" drugi className="space-y-2 border-t border-ramka pt-3">
                <label className="etykieta" htmlFor="powod">Powód odrzucenia</label>
                <input id="powod" name="powod" className="pole" required minLength={5} maxLength={500} />
              </FormularzAkcji>
            </>)}
            {k.status === "ZAAKCEPTOWANA" && przycisk("wstrzymaj", "Wstrzymaj", true)}
            {k.status === "WSTRZYMANA" && przycisk("wznow", "Wznów (ponowna akceptacja)")}
            {(k.status === "ZAAKCEPTOWANA" || k.status === "WSTRZYMANA") && przycisk("zakoncz", "Zakończ kampanię", true)}
          </section>
          <section className="karta space-y-2 p-5 text-sm">
            <h2 className="text-lg">Rozliczenie</h2>
            <p>Cena kampanii: <strong>{zlote(k.cenaGrosze)}</strong></p>
            {k.cenaGrosze == null && <p className="text-xs text-pomocniczy">Cennik kampanii do ustalenia przez właściciela – bez ceny faktura jest niedostępna.</p>}
            {k.faktury.map((f) => <p key={f.id}>Faktura: <Link className="link" href="/panel/portfel/faktury">{f.numer ?? "robocza"}</Link> ({f.status.toLowerCase()})</p>)}
            {k.cenaGrosze != null && <FormularzAkcji akcja={fakturaKampanii.bind(null, k.id)} przycisk="Utwórz fakturę roboczą" drugi className="" />}
          </section>
          <section className="karta p-5">
            <h2 className="mb-2 text-lg">Historia</h2>
            <ol className="space-y-1 text-xs">{historia.map((h) => <li key={h.id}><span className="text-pomocniczy">{dataGodzina(h.kiedy)}</span> · {h.akcja.replace("kampania.", "")} · {String((h.zmiany as Record<string, unknown> | null)?.kto ?? "")}</li>)}</ol>
          </section>
        </aside>
      </div>
    </>
  );
}
