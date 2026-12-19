"use client";

import { useActionState } from "react";
import { zapiszProdukt, zatwierdzProdukt, type StanFormularza } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export interface DaneFormularza {
  slug: string;
  wartosci: Record<string, string>;
  atrybuty: { klucz: string; etykieta: string; wartosc: string }[];
  wymogi: { id: string; klucz: string; etykieta: string; wartosc: string; poziom: string; sourceUrl: string; strona: string; data: string; status: string }[];
  historiaCen: { kwota: string; zrodlo: string; od: string }[];
  log: { akcja: string; kto: string; kiedy: string }[];
  status: string;
  zweryfikowal: string | null;
  mozeZatwierdzac: boolean;
}

const poziomy = [["MUSI", "musi"], ["POWINNO", "powinno"], ["NIE_DOTYCZY", "nie dotyczy"], ["DO_WERYFIKACJI", "do weryfikacji"]];
const tn = [["NIEZNANE", "nieznane"], ["TAK", "tak"], ["NIE", "nie"]];

function Pole({ n, e, w, b, typ = "text" }: { n: string; e: string; w: Record<string, string>; b?: Record<string, string>; typ?: string }) {
  return (
    <div>
      <label className="etykieta" htmlFor={n}>{e}</label>
      <input id={n} name={n} type={typ} step="any" className="pole" defaultValue={w[n] ?? ""} placeholder="brak danych" aria-invalid={!!b?.[n]} />
      {b?.[n] && <p className="mt-1 text-xs font-semibold text-red-700">{b[n]}</p>}
    </div>
  );
}

function Wybor({ n, e, w, opcje }: { n: string; e: string; w: Record<string, string>; opcje: string[][] }) {
  return (
    <div>
      <label className="etykieta" htmlFor={n}>{e}</label>
      <select id={n} name={n} className="pole" defaultValue={w[n]}>{opcje.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </div>
  );
}

function Komunikat({ s }: { s?: StanFormularza }) {
  if (!s) return null;
  if (s.ok) return <p className="rounded-xl border border-dotacja/25 bg-dotacja/5 px-4 py-3 text-sm font-semibold text-dotacja" role="status">{s.ok}</p>;
  const lista = [...Object.values(s.bledy ?? {}), ...(s.braki ?? [])];
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      <p className="font-semibold">{s.braki ? "Nie można zatwierdzić:" : "Popraw błędy:"}</p>
      <ul className="mt-1 list-disc pl-5">{lista.map((x) => <li key={x}>{x}</li>)}</ul>
    </div>
  );
}

export function FormularzProduktu({ d }: { d: DaneFormularza }) {
  const [stan, zapisz, zapisuje] = useActionState(zapiszProdukt.bind(null, d.slug), undefined);
  const [stanZ, zatwierdz, zatwierdza] = useActionState(zatwierdzProdukt.bind(null, d.slug), undefined);
  const wpisane = stan?.wartosci ?? {};
  const w: Record<string, string> = { ...d.wartosci, ...wpisane };
  const v = (n: string, domyslna: string) => wpisane[n] ?? domyslna;
  const b = stan?.bledy;
  return (
    <div className="space-y-6">
      <div className="karta flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-sm text-pomocniczy">Status</p>
          <p className="font-semibold">{d.status === "ZWERYFIKOWANE" ? `zweryfikowane (${d.zweryfikowal})` : "do weryfikacji"}</p>
        </div>
        {d.mozeZatwierdzac && (
          <FormularzBezResetu action={zatwierdz} stan={stanZ}><button className="przycisk-drugi" disabled={zatwierdza}>{zatwierdza ? "Sprawdzam…" : "Zatwierdź (nadzór)"}</button></FormularzBezResetu>
        )}
      </div>
      <Komunikat s={stanZ} />
      <FormularzBezResetu action={zapisz} stan={stan} className="space-y-6">
        <section className="karta p-5">
          <h2 className="text-lg">Pola wspólne</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Wybor n="klasa" e="Klasa sprzętu" w={w} opcje={[["", "brak danych"], ["BUDZET", "budżet"], ["SREDNIA", "średnia"], ["PREMIUM", "premium"]]} />
            <Pole n="moc" e="Moc nominalna (kW)" w={w} b={b} />
            <Pole n="mocMin" e="Moc min. (kW)" w={w} b={b} />
            <Pole n="mocMax" e="Moc maks. (kW)" w={w} b={b} />
            <Pole n="gwarancja" e="Gwarancja (lata)" w={w} b={b} />
            <Pole n="sourceUrl" e="source_url karty technicznej" w={w} b={b} />
            <Wybor n="listaZum" e="Lista ZUM" w={w} opcje={tn} />
            <Wybor n="ekoprojekt" e="Ekoprojekt / klasa 5" w={w} opcje={tn} />
            <Wybor n="wymaga3Faz" e="Wymaga 3 faz" w={w} opcje={tn} />
            <Pole n="cena" e="Cena sprzedaży brutto (zł)" w={w} b={b} />
            <Pole n="zrodloCeny" e="Źródło ceny" w={w} b={b} />
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div><label className="etykieta" htmlFor="wymaganiaGwarancji">Wymagania gwarancyjne</label><textarea id="wymaganiaGwarancji" name="wymaganiaGwarancji" className="pole py-3" rows={2} defaultValue={w.wymaganiaGwarancji} /></div>
            <div><label className="etykieta" htmlFor="opis">Opis własny</label><textarea id="opis" name="opis" className="pole py-3" rows={2} defaultValue={w.opis} /></div>
            <div><label className="etykieta" htmlFor="zalety">Zalety (jedna w linii)</label><textarea id="zalety" name="zalety" className="pole py-3" rows={3} defaultValue={w.zalety} /></div>
            <div><label className="etykieta" htmlFor="wady">Wady (jedna w linii)</label><textarea id="wady" name="wady" className="pole py-3" rows={3} defaultValue={w.wady} /></div>
          </div>
        </section>

        <section className="karta p-5">
          <h2 className="text-lg">Atrybuty kategorii</h2>
          {d.atrybuty.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Brak definicji atrybutów.</p> : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {d.atrybuty.map((a) => <Pole key={a.klucz} n={`a-${a.klucz}`} e={a.etykieta} w={{ [`a-${a.klucz}`]: v(`a-${a.klucz}`, a.wartosc) }} />)}
            </div>
          )}
        </section>

        <section className="karta p-5">
          <h2 className="text-lg">Wymagania kominowe (sekcja 5a)</h2>
          <p className="mt-1 text-sm text-pomocniczy">„Musi” i „powinno” wymagają wartości, source_url i numeru strony dokumentu. Brak informacji = „do weryfikacji”.</p>
          <div className="mt-4 space-y-3">
            {d.wymogi.map((k) => (
              <fieldset key={k.id} className="rounded-xl border border-popiol p-4">
                <legend className="px-2 text-sm font-semibold">{k.etykieta}</legend>
                {b?.[`k-${k.id}`] && <p className="mb-2 text-xs font-semibold text-red-700">{b[`k-${k.id}`]}</p>}
                <div className="grid gap-3 md:grid-cols-6">
                  <div className="md:col-span-2"><label className="etykieta" htmlFor={`k-${k.id}-w`}>Wartość</label><input id={`k-${k.id}-w`} name={`k-${k.id}-w`} className="pole" defaultValue={v(`k-${k.id}-w`, k.wartosc)} placeholder="brak danych" /></div>
                  <div><label className="etykieta" htmlFor={`k-${k.id}-p`}>Poziom</label><select id={`k-${k.id}-p`} name={`k-${k.id}-p`} className="pole" defaultValue={v(`k-${k.id}-p`, k.poziom)}>{poziomy.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select></div>
                  <div><label className="etykieta" htmlFor={`k-${k.id}-u`}>source_url</label><input id={`k-${k.id}-u`} name={`k-${k.id}-u`} className="pole" defaultValue={v(`k-${k.id}-u`, k.sourceUrl)} /></div>
                  <div><label className="etykieta" htmlFor={`k-${k.id}-s`}>Strona</label><input id={`k-${k.id}-s`} name={`k-${k.id}-s`} className="pole" inputMode="numeric" defaultValue={v(`k-${k.id}-s`, k.strona)} /></div>
                  <div><label className="etykieta" htmlFor={`k-${k.id}-d`}>Data dokumentu</label><input id={`k-${k.id}-d`} name={`k-${k.id}-d`} type="date" className="pole" defaultValue={v(`k-${k.id}-d`, k.data)} /></div>
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        <Komunikat s={stan} />
        <button className="przycisk" disabled={zapisuje}>{zapisuje ? "Zapisywanie…" : "Zapisz zmiany"}</button>
      </FormularzBezResetu>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="karta p-5">
          <h2 className="text-lg">Historia cen</h2>
          {d.historiaCen.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Brak cen.</p> : (
            <ul className="mt-2 space-y-1 text-sm">{d.historiaCen.map((c, i) => <li key={i} className="flex justify-between gap-3"><span>{c.od} · {c.zrodlo}</span><strong>{c.kwota}</strong></li>)}</ul>
          )}
        </section>
        <section className="karta p-5">
          <h2 className="text-lg">Log zmian</h2>
          {d.log.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Brak zmian.</p> : (
            <ul className="mt-2 space-y-1 text-sm">{d.log.map((l, i) => <li key={i}>{l.kiedy} · {l.kto} · {l.akcja}</li>)}</ul>
          )}
        </section>
      </div>
    </div>
  );
}
