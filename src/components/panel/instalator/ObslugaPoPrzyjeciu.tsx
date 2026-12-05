import { db } from "@/lib/db";
import { Odznaka, DoWeryfikacji } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { data, dataGodzina } from "@/lib/format";
import { wczytajModuly } from "@/lib/moduly/serwer";
import { stanPrzegladu } from "@/lib/przeglady/serwer";
import { ETYKIETY_SERWISU } from "@/lib/przeglady/reguly";
import { ETYKIETY_OPINII } from "@/lib/opinie/reguly";
import { ETYKIETY_STATUSU_PLIKU } from "@/lib/pliki/dostep";
import { ZASTRZEZENIE_WNIOSKU, braki, checklista, nazwaEtapu, type Odhaczone } from "@/lib/wnioski/reguly";
import { widocznyKontakt } from "@/lib/zapytania/przejscia";
import { akcjaDokument, akcjaMontaz, akcjaOdhacz, akcjaOdpowiedz, akcjaRozpocznijWniosek, akcjaWniosek } from "@/app/(panele)/instalator/zapytania/[id]/akcjeObslugi";

const dzis = () => new Date().toISOString().slice(0, 10);

/** Sekcje fazy D w szczegółach zapytania instalatora: montaż i przegląd (15c), wniosek o dotację (15d), opinia (15b). */
export async function ObslugaPoPrzyjeciu({ zapytanieId }: { zapytanieId: string }) {
  const z = await db().zapytanie.findUnique({
    where: { id: zapytanieId },
    include: {
      instalacja: { include: { zapytanie: { include: { zgody: true } }, przypomnienia: true, zapytaniaSerwisowe: true } },
      wniosekDotacji: { include: { dokumenty: { where: { plik: { usunieto: null } }, include: { plik: { select: { id: true, nazwa: true, status: true } } } } } },
      opinia: true,
    },
  });
  if (!z || !widocznyKontakt(z.status) || z.zanonimizowano) return null;
  const m = await wczytajModuly();
  const przeglad = z.instalacja ? await stanPrzegladu(z.instalacja, m.przeglady) : null;
  const wn = z.wniosekDotacji;
  const dokumenty = wn?.dokumenty.filter((d) => d.plik.status !== "CZERWONY") ?? [];
  const lista = wn ? checklista(m.wnioski, wn.scenariusz, "wszystko", dokumenty, wn.odhaczone as Odhaczone | null) : null;
  const numer = z.numer;

  return (
    <>
      <section className="karta p-5" id="montaz">
        <h2 className="mb-3 text-lg">Montaż i przeglądy</h2>
        {z.instalacja && przeglad ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-pomocniczy">Urządzenie</dt><dd className="font-semibold">{z.instalacja.urzadzenie}{z.instalacja.numerSeryjny ? ` (nr ${z.instalacja.numerSeryjny})` : ""}</dd></div>
            <div><dt className="text-pomocniczy">Data montażu</dt><dd className="font-semibold">{data(z.instalacja.dataMontazu)}</dd></div>
            <div><dt className="text-pomocniczy">Kolejny przegląd</dt><dd className="font-semibold">{przeglad.termin ? data(przeglad.termin) : <DoWeryfikacji />}</dd></div>
            <div><dt className="text-pomocniczy">Przypomnienia</dt><dd className="font-semibold">{!przeglad.zgoda || z.instalacja.przypomnieniaWylaczone ? "klient nie wyraził zgody / wyłączył" : m.przeglady.wlaczony ? "włączone" : "moduł wyłączony"}</dd></div>
            {przeglad.serwis && <div className="sm:col-span-2"><dt className="text-pomocniczy">Zapytanie serwisowe</dt><dd className="font-semibold">{ETYKIETY_SERWISU[przeglad.serwis.status]} – <a className="link" href="/instalator/serwis">przejdź do serwisu</a></dd></div>}
            {!przeglad.interwal && <p className="text-xs text-pomocniczy sm:col-span-2">Brak interwału przeglądu w DTR produktu i w ustawieniach – przypomnienia nie będą wysyłane, dopóki nadzór go nie uzupełni.</p>}
          </dl>
        ) : z.status === "PRZEGRANA" ? <p className="text-sm text-pomocniczy">Zapytanie zamknięte.</p> : (
          <FormularzAkcji akcja={akcjaMontaz.bind(null, numer)} przycisk="Montaż zakończony" potwierdz="Zapisać montaż jako zakończony? Klient dostanie informację e-mail.">
            <p className="text-sm text-pomocniczy">Zapisz zamontowane urządzenie – na tej podstawie klient dostanie przypomnienia o przeglądach i prośbę o opinię.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="etykieta" htmlFor="urzadzenie">Urządzenie (producent i model)</label>
                <input id="urzadzenie" name="urzadzenie" className="pole" required minLength={3} maxLength={200} defaultValue={z.produktSlug?.replaceAll("-", " ") ?? ""} /></div>
              <div><label className="etykieta" htmlFor="dataMontazu">Data montażu</label>
                <input id="dataMontazu" name="dataMontazu" type="date" className="pole" required max={dzis()} defaultValue={dzis()} /></div>
              <div><label className="etykieta" htmlFor="numerSeryjny">Numer seryjny (opcjonalnie)</label>
                <input id="numerSeryjny" name="numerSeryjny" className="pole" maxLength={100} /></div>
            </div>
          </FormularzAkcji>
        )}
      </section>

      {m.wnioski.wlaczony && (
        <section className="karta p-5" id="wniosek">
          <h2 className="mb-3 text-lg">Wniosek o dotację</h2>
          {!wn ? (
            <FormularzAkcji akcja={akcjaRozpocznijWniosek.bind(null, numer)} przycisk="Rozpocznij wniosek" drugi>
              <p className="text-sm text-pomocniczy">Klient nie rozpoczął jeszcze wniosku. Możesz utworzyć listę dokumentów i pilnować terminów razem z nim.</p>
            </FormularzAkcji>
          ) : (
            <div className="space-y-4">
              <FormularzAkcji akcja={akcjaWniosek.bind(null, numer)} przycisk="Zapisz wniosek">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className="etykieta" htmlFor="scenariusz">Scenariusz</label>
                    <select id="scenariusz" name="scenariusz" className="pole" defaultValue={wn.scenariusz ?? ""}>
                      <option value="">– nie wybrano –</option>
                      {m.wnioski.scenariusze.map((s) => <option key={s.klucz} value={s.klucz}>{s.nazwa}</option>)}
                    </select>
                    {m.wnioski.scenariusze.length === 0 && <p className="mt-1 text-xs text-pomocniczy">Nadzór nie uzupełnił jeszcze scenariuszy z dokumentów programu <DoWeryfikacji /></p>}</div>
                  <div><label className="etykieta" htmlFor="etap">Etap</label>
                    <select id="etap" name="etap" className="pole" defaultValue={wn.etap}>{m.wnioski.etapy.map((e) => <option key={e.klucz} value={e.klucz}>{e.nazwa}</option>)}</select></div>
                  <div><label className="etykieta" htmlFor="terminUzupelnienia">Termin złożenia / uzupełnienia</label>
                    <input id="terminUzupelnienia" name="terminUzupelnienia" type="date" className="pole" defaultValue={wn.terminUzupelnienia?.toISOString().slice(0, 10) ?? ""} /></div>
                  <div className="sm:col-span-2"><label className="etykieta" htmlFor="uwagi">Uwagi dla klienta</label>
                    <textarea id="uwagi" name="uwagi" rows={2} maxLength={2000} className="pole" defaultValue={wn.uwagi ?? ""} /></div>
                </div>
              </FormularzAkcji>
              <p className="text-sm">Etap: <strong>{nazwaEtapu(m.wnioski, wn.etap)}</strong>{lista ? ` · braki: ${braki(lista).length} z ${lista.length}` : ""}</p>
              {lista && lista.length > 0 && (
                <>
                  <ul className="divide-y divide-ramka text-sm">
                    {lista.map((p) => (
                      <li key={p.klucz} className="flex flex-wrap items-center gap-2 py-2">
                        <span aria-hidden>{p.gotowe ? "✓" : "○"}</span><strong>{p.nazwa}</strong>
                        <Odznaka rodzaj={p.dla === "instalator" ? "weryfikacja" : "neutralna"}>{p.dla === "klient" ? "klient" : p.dla === "instalator" ? "Ty" : "klient lub Ty"}</Odznaka>
                        {p.pliki > 0 && <span className="text-xs text-pomocniczy">plików: {p.pliki}</span>}
                        {p.odhaczyl && <span className="text-xs text-pomocniczy">oznaczył: {p.odhaczyl}</span>}
                        <FormularzAkcji akcja={akcjaOdhacz.bind(null, numer)} przycisk={p.odhaczyl ? "cofnij" : "gotowe"} drugi className="inline-flex items-center gap-2 [&>button]:px-2 [&>button]:py-0.5 [&>button]:text-xs">
                          <input type="hidden" name="klucz" value={p.klucz} /><input type="hidden" name="gotowe" value={p.odhaczyl ? "nie" : "tak"} />
                        </FormularzAkcji>
                      </li>
                    ))}
                  </ul>
                  {dokumenty.length > 0 && (
                    <ul className="space-y-1 text-xs">{dokumenty.map((d) => <li key={d.id}><a className="link" href={`/api/pliki/${d.plik.id}`}>{d.plik.nazwa}</a> · {lista.find((p) => p.klucz === d.klucz)?.nazwa ?? d.klucz} · {ETYKIETY_STATUSU_PLIKU[d.plik.status]} · {d.dodal === "klient" ? "od klienta" : d.dodal} · {dataGodzina(d.utworzono)}</li>)}</ul>
                  )}
                  <FormularzAkcji akcja={akcjaDokument.bind(null, numer)} przycisk="Dodaj dokument" drugi className="space-y-2 rounded-xl border border-ramka p-3">
                    <select name="klucz" className="pole" required defaultValue="" aria-label="Pozycja listy"><option value="" disabled>Pozycja listy…</option>{lista.map((p) => <option key={p.klucz} value={p.klucz}>{p.nazwa}</option>)}</select>
                    <input name="plik" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic" className="pole" required aria-label="Plik" />
                  </FormularzAkcji>
                </>
              )}
              <p className="text-xs text-pomocniczy">{ZASTRZEZENIE_WNIOSKU}</p>
            </div>
          )}
        </section>
      )}

      {z.opinia && (
        <section className="karta p-5" id="opinia">
          <h2 className="mb-2 text-lg">Opinia klienta</h2>
          <p className="text-sm"><span className="text-plomien">{"★".repeat(z.opinia.ocena)}</span><span className="text-popiol">{"★".repeat(5 - z.opinia.ocena)}</span> · {ETYKIETY_OPINII[z.opinia.status]}{!m.opinie.wlaczony && " · publikacja opinii jest wyłączona"}</p>
          {z.opinia.komentarz && <p className="mt-1 text-sm">{z.opinia.komentarz}</p>}
          <FormularzAkcji akcja={akcjaOdpowiedz.bind(null, numer, z.opinia.id)} przycisk="Zapisz odpowiedź" drugi className="mt-3 space-y-2">
            <label className="etykieta" htmlFor="odpowiedz">Twoja odpowiedź</label>
            <textarea id="odpowiedz" name="odpowiedz" rows={2} maxLength={2000} className="pole" defaultValue={z.opinia.odpowiedz ?? ""} required />
          </FormularzAkcji>
        </section>
      )}
    </>
  );
}
