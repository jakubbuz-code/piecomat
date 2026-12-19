import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { data } from "@/lib/format";
import { ktoZmienil, wczytajModul } from "@/lib/moduly/serwer";
import { braki, checklista, nazwaEtapu, ZASTRZEZENIE_WNIOSKU, type Odhaczone } from "@/lib/wnioski/reguly";
import { akcjaDodajDokumentScenariusza, akcjaDodajScenariusz, akcjaUstawieniaWnioskow, akcjaUsunDokumentScenariusza, akcjaUsunScenariusz, akcjaWniosekNadzor } from "../obsluga-klienta/akcje";

export const dynamic = "force-dynamic";
const DLA = { klient: "klient", instalator: "instalator", oba: "klient lub instalator" } as const;

export default async function Wnioski() {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <><TytulPanelu tytul="Wnioski o dotację" /><p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p></>;
  const [u, zmiana, wnioski] = await Promise.all([
    wczytajModul("wnioski"), ktoZmienil("wnioski"),
    db().wniosekDotacji.findMany({ orderBy: { zmieniono: "desc" }, take: 100, include: { zapytanie: { select: { numer: true, zanonimizowano: true, instalator: { select: { nazwa: true } } } }, dokumenty: { where: { plik: { usunieto: null, status: { not: "CZERWONY" } } }, select: { klucz: true } } } }),
  ]);
  return (
    <>
      <TytulPanelu tytul="Wnioski o dotację (15d)" opis="Lista dokumentów zależna od scenariusza, etapy wniosku i przypomnienia. Platforma porządkuje – nie składa wniosku." akcje={u.wlaczony ? <Odznaka rodzaj="ok">moduł włączony</Odznaka> : <Odznaka>moduł wyłączony</Odznaka>} />
      <p className="text-sm text-pomocniczy">{ZASTRZEZENIE_WNIOSKU} {zmiana ? `Ostatnia zmiana ustawień: ${zmiana.zatwierdzil}, ${data(zmiana.zmieniono)}.` : "Ustawienia domyślne."}</p>

      <Sekcja tytul="Scenariusze i wymagane dokumenty" opis="Uzupełniaj WYŁĄCZNIE z dokumentów programu (regulamin, załączniki) – każda pozycja wymaga źródła. Pusta lista = klient i instalator widzą „do weryfikacji”.">
        {u.scenariusze.length === 0 && <p className="karta mb-4 p-5 text-sm">Brak scenariuszy <DoWeryfikacji /> – do uzupełnienia z dokumentów programu.</p>}
        <div className="space-y-4">
          {u.scenariusze.map((s) => (
            <div key={s.klucz} className="karta p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base">{s.nazwa} <span className="text-xs font-normal text-pomocniczy">({s.klucz})</span></h3>
                <FormularzAkcji akcja={akcjaUsunScenariusz.bind(null, s.klucz)} przycisk="Usuń scenariusz" drugi potwierdz={`Usunąć scenariusz „${s.nazwa}”?`} className="flex items-center gap-2" />
              </div>
              {s.dokumenty.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Lista dokumentów pusta <DoWeryfikacji /></p> : (
                <ul className="mt-3 divide-y divide-ramka text-sm">
                  {s.dokumenty.map((d) => (
                    <li key={d.klucz} className="flex flex-wrap items-start justify-between gap-2 py-2">
                      <span><strong>{d.nazwa}</strong> · <Odznaka>{DLA[d.dla]}</Odznaka>{d.opis && <span className="block text-pomocniczy">{d.opis}</span>}<span className="block text-xs text-pomocniczy">Źródło: {d.zrodlo}</span></span>
                      <FormularzAkcji akcja={akcjaUsunDokumentScenariusza.bind(null, s.klucz, d.klucz)} przycisk="Usuń" drugi className="flex items-center gap-2 [&>button]:px-3 [&>button]:py-1 [&>button]:text-xs" />
                    </li>
                  ))}
                </ul>
              )}
              <details className="mt-3">
                <summary className="link cursor-pointer text-sm">Dodaj dokument do listy</summary>
                <FormularzAkcji akcja={akcjaDodajDokumentScenariusza.bind(null, s.klucz)} przycisk="Dodaj" className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div><label className="etykieta" htmlFor={`n-${s.klucz}`}>Nazwa dokumentu</label><input id={`n-${s.klucz}`} name="nazwa" className="pole" required minLength={2} maxLength={200} /></div>
                  <div><label className="etykieta" htmlFor={`d-${s.klucz}`}>Kto przygotowuje</label>
                    <select id={`d-${s.klucz}`} name="dla" className="pole">{Object.entries(DLA).map(([k, e]) => <option key={k} value={k}>{e}</option>)}</select></div>
                  <div className="sm:col-span-2"><label className="etykieta" htmlFor={`z-${s.klucz}`}>Źródło (dokument programu, wersja, strona)</label><input id={`z-${s.klucz}`} name="zrodlo" className="pole" required minLength={3} maxLength={300} /></div>
                  <div className="sm:col-span-2"><label className="etykieta" htmlFor={`o-${s.klucz}`}>Opis dla klienta (opcjonalnie)</label><input id={`o-${s.klucz}`} name="opis" className="pole" maxLength={500} /></div>
                </FormularzAkcji>
              </details>
            </div>
          ))}
        </div>
        <FormularzAkcji akcja={akcjaDodajScenariusz} przycisk="Dodaj scenariusz" drugi className="karta mt-4 flex flex-wrap items-end gap-3 p-5">
          <div className="min-w-0 flex-1"><label className="etykieta" htmlFor="nazwa-sc">Nowy scenariusz (np. wariant programu z dokumentów)</label><input id="nazwa-sc" name="nazwa" className="pole" required minLength={2} maxLength={200} /></div>
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul="Etapy i przypomnienia">
        <FormularzAkcji akcja={akcjaUstawieniaWnioskow} przycisk="Zapisz" className="karta grid gap-4 p-5 sm:grid-cols-2">
          <div><label className="etykieta" htmlFor="etapy">Etapy wniosku (jeden w wierszu, w kolejności)</label>
            <textarea id="etapy" name="etapy" rows={6} className="pole" defaultValue={u.etapy.map((e) => e.nazwa).join("\n")} required /></div>
          <div><label className="etykieta" htmlFor="dniPrzypomnienia">Przypomnienie o brakach: ile dni przed terminem</label>
            <input id="dniPrzypomnienia" name="dniPrzypomnienia" type="number" min={0} max={365} className="pole" defaultValue={u.dniPrzypomnienia ?? ""} placeholder="puste = bez przypomnień" />
            <p className="mt-1 text-xs text-pomocniczy">E-mail do klienta najwyżej raz na dobę, gdy na jego liście są braki.</p></div>
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul={`Wnioski (${wnioski.length})`}>
        <Tabela naglowki={["Zapytanie", "Instalator", "Scenariusz", "Etap / termin", "Braki", "Zmiana"]}>
          {wnioski.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak wniosków.</td></tr>}
          {wnioski.map((w) => {
            const lista = checklista(u, w.scenariusz, "wszystko", w.dokumenty, w.odhaczone as Odhaczone | null);
            return (
              <tr key={w.id} className="align-top">
                <td className="px-4 py-3 font-semibold">{w.zapytanie.numer}{w.zapytanie.zanonimizowano && <span className="block text-xs font-normal">zanonimizowane</span>}</td>
                <td className="px-4 py-3">{w.zapytanie.instalator?.nazwa ?? "—"}</td>
                <td className="px-4 py-3">{u.scenariusze.find((s) => s.klucz === w.scenariusz)?.nazwa ?? (w.scenariusz ?? "nie wybrano")}</td>
                <td className="px-4 py-3">{nazwaEtapu(u, w.etap)}{w.terminUzupelnienia && <span className="block text-xs">termin {data(w.terminUzupelnienia)}</span>}</td>
                <td className="px-4 py-3">{lista ? `${braki(lista).length} / ${lista.length}` : "—"}</td>
                <td className="px-4 py-3">
                  <details><summary className="link cursor-pointer text-xs">zmień</summary>
                    <FormularzAkcji akcja={akcjaWniosekNadzor.bind(null, w.zapytanieId)} przycisk="Zapisz" drugi className="mt-2 space-y-2">
                      <select name="scenariusz" className="pole" defaultValue={w.scenariusz ?? ""} aria-label="Scenariusz"><option value="">– nie wybrano –</option>{u.scenariusze.map((s) => <option key={s.klucz} value={s.klucz}>{s.nazwa}</option>)}</select>
                      <select name="etap" className="pole" defaultValue={w.etap} aria-label="Etap">{u.etapy.map((e) => <option key={e.klucz} value={e.klucz}>{e.nazwa}</option>)}</select>
                      <input name="terminUzupelnienia" type="date" className="pole" defaultValue={w.terminUzupelnienia?.toISOString().slice(0, 10) ?? ""} aria-label="Termin" />
                      <input name="uwagi" className="pole" defaultValue={w.uwagi ?? ""} maxLength={2000} aria-label="Uwagi" placeholder="Uwagi" />
                    </FormularzAkcji>
                  </details>
                </td>
              </tr>
            );
          })}
        </Tabela>
      </Sekcja>
    </>
  );
}
