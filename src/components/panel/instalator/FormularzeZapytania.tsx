"use client";

import { useActionState } from "react";
import { akcjaKonfiguracja, akcjaOcenPlik, akcjaStatus, akcjaZglos, type Stan } from "@/app/(panele)/instalator/zapytania/[id]/akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const Komunikat = ({ s }: { s: Stan }) =>
  s?.blad ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>
  : s?.ok ? <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

export function PrzyjmijOdrzuc({ numer, powody, oplata, bezPrzyjecia = false }: { numer: string; powody: string[]; oplata?: string | null; bezPrzyjecia?: boolean }) {
  const [s, akcja, trwa] = useActionState(akcjaStatus.bind(null, numer), undefined);
  return (
    <div className="space-y-4">
      {!bezPrzyjecia && <FormularzBezResetu action={akcja} stan={s} className="space-y-3">
        <input type="hidden" name="status" value="PRZYJETE" />
        {oplata && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="potwierdzOplate" value="tak" required className="mt-1 h-4 w-4" />
            <span>Potwierdzam pobranie <strong>{oplata}</strong> z portfela za to zapytanie.</span>
          </label>
        )}
        <button className="przycisk w-full" disabled={trwa}>Przyjmij zapytanie</button>
      </FormularzBezResetu>}
      <FormularzBezResetu action={akcja} stan={s} className={bezPrzyjecia ? "space-y-2" : "space-y-2 border-t border-popiol pt-4"}>
        <input type="hidden" name="status" value="ODRZUCONE" />
        <label className="etykieta" htmlFor="powod-odrzucenia">Powód odrzucenia</label>
        <select id="powod-odrzucenia" name="powod" className="pole" required defaultValue="">
          <option value="" disabled>Wybierz…</option>
          {powody.map((p) => <option key={p}>{p}</option>)}
        </select>
        <button className="przycisk-drugi w-full" disabled={trwa}>Odrzuć</button>
      </FormularzBezResetu>
      <Komunikat s={s} />
    </div>
  );
}

export function ZmianaStatusu({ numer, statusy }: { numer: string; statusy: [string, string][] }) {
  const [s, akcja, trwa] = useActionState(akcjaStatus.bind(null, numer), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <label className="etykieta" htmlFor="status">Nowy status</label>
      <select id="status" name="status" className="pole" required defaultValue="">
        <option value="" disabled>Wybierz…</option>
        {statusy.map(([k, e]) => <option key={k} value={k}>{e}</option>)}
      </select>
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Zapisuję…" : "Zmień status"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function ZglosNiepoprawne({ numer, powody }: { numer: string; powody: readonly string[] }) {
  const [s, akcja, trwa] = useActionState(akcjaZglos.bind(null, numer), undefined);
  if (s?.ok) return <Komunikat s={s} />;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <label className="etykieta" htmlFor="powod-zgloszenia">Powód</label>
      <select id="powod-zgloszenia" name="powod" className="pole" required defaultValue="">
        <option value="" disabled>Wybierz…</option>
        {powody.map((p) => <option key={p}>{p}</option>)}
      </select>
      <label className="etykieta" htmlFor="opis-zgloszenia">Opis (co się stało)</label>
      <textarea id="opis-zgloszenia" name="opis" className="pole min-h-24" maxLength={1000} placeholder="Np. numer nieaktywny, trzy próby kontaktu 5.12." />
      <button className="przycisk-drugi w-full" disabled={trwa}>{trwa ? "Wysyłam…" : "Zgłoś jako niepoprawne"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

type PozycjaBomFormularza = { nazwa: string; ilosc: number; jednostka: string; rodzaj: string } | null;

/** Weryfikacja konfiguracji (sekcja 11): zatwierdzenie, poprawka (opis i/lub zmiana pozycji zestawu) albo oględziny. */
export function WeryfikacjaKonfiguracji({ numer, bom, zablokowana }: { numer: string; bom: PozycjaBomFormularza[]; zablokowana: boolean }) {
  const [s, akcja, trwa] = useActionState(akcjaKonfiguracja.bind(null, numer), undefined);
  if (zablokowana) return <p className="text-sm text-pomocniczy">Klient wpłacił już za zestaw – konfiguracji nie można zmienić. Zmiany uzgodnij z nadzorem Piecomatu.</p>;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      {bom.length > 0 && (
        <details className="rounded-xl border border-ramka p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Pozycje zestawu (BOM) – poprawka</summary>
          <p className="mt-2 text-xs text-pomocniczy">Zmień ilość albo wpisz 0, aby usunąć. Zmiany zapisz przyciskiem „Zapisz poprawioną konfigurację”. Ceny policzy cennik Piecomatu.</p>
          <ul className="mt-2 space-y-2">
            {bom.map((p, i) => p && (
              <li key={i} className="flex items-center justify-between gap-2">
                <label htmlFor={`ilosc-${i}`} className="text-xs">{p.nazwa}{p.rodzaj === "montaz" ? " (montaż)" : ""}</label>
                <span className="flex shrink-0 items-center gap-1"><input id={`ilosc-${i}`} name={`ilosc-${i}`} className="pole h-9 w-20 py-1 text-xs" inputMode="decimal" defaultValue={String(p.ilosc).replace(".", ",")} /><span className="text-xs">{p.jednostka}</span></span>
              </li>
            ))}
          </ul>
          <input type="hidden" name="pozycji" value={bom.length} />
          <div className="mt-3 grid grid-cols-[1fr_70px] gap-2">
            <input name="dodajSlug" className="pole h-9 py-1 text-xs" placeholder="dodaj produkt: adres (slug) z bazy" aria-label="Slug dodawanego produktu" maxLength={200} />
            <input name="dodajIlosc" className="pole h-9 py-1 text-xs" placeholder="ilość" aria-label="Ilość dodawanego produktu" inputMode="decimal" />
          </div>
          <select name="dodajRodzaj" className="pole mt-2 h-9 py-1 text-xs" aria-label="Rodzaj dodawanej pozycji" defaultValue="osprzet">
            <option value="osprzet">osprzęt</option><option value="urzadzenie">urządzenie</option><option value="komin">element kominowy</option>
          </select>
        </details>
      )}
      <label className="etykieta" htmlFor="uwagi-konf">Uwagi / opis poprawek</label>
      <textarea id="uwagi-konf" name="uwagi" className="pole min-h-20" maxLength={2000} placeholder="Przy poprawce opisz zmiany (urządzenie, moc, BOM, elementy kominowe)." />
      <div className="grid gap-2">
        <button name="decyzja" value="ZATWIERDZONA" className="przycisk" disabled={trwa}>Zatwierdź konfigurację</button>
        <button name="decyzja" value="POPRAWIONA" className="przycisk-drugi" disabled={trwa}>Zapisz poprawioną konfigurację</button>
        <button name="decyzja" value="OGLEDZINY" className="przycisk-drugi" disabled={trwa}>Zleć oględziny</button>
      </div>
      <p className="text-xs text-pomocniczy">Zmiana konfiguracji przed płatnością anuluje nieopłacone zamówienie klienta (klient przygotuje je ponownie).</p>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function OcenaPliku({ numer, plikId }: { numer: string; plikId: string }) {
  const [s, akcja, trwa] = useActionState(akcjaOcenPlik.bind(null, numer, plikId), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-2 space-y-1">
      <input name="notatka" className="pole h-9 py-1 text-xs" placeholder="Powód odrzucenia" aria-label="Powód odrzucenia pliku" maxLength={500} />
      <div className="flex gap-2">
        <button name="status" value="ZIELONY" className="przycisk-drugi px-3 py-1 text-xs" disabled={trwa}>OK</button>
        <button name="status" value="CZERWONY" className="przycisk-drugi px-3 py-1 text-xs" disabled={trwa}>Odrzuć</button>
      </div>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}
