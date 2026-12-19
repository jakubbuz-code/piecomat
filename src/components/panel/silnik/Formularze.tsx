"use client";

import { useActionState } from "react";
import { Komunikat, type StanCennika } from "@/components/panel/cenniki/FormularzStawek";
import type { DefinicjaPola, PolaGrupy } from "@/lib/silnik/wspolczynniki";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

type Akcja = (s: StanCennika, f: FormData) => Promise<StanCennika>;
const pole = (v: number | string | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

/** Propozycja (szkic) wartości grupy współczynników – zapis nie zmienia doboru do czasu zatwierdzenia. */
export function FormularzWspolczynnika({ akcja, klucz, pola, wartosci }: { akcja: Akcja; klucz: string; pola: DefinicjaPola[]; wartosci: PolaGrupy }) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wyslij} stan={s} className="space-y-3">
      <input type="hidden" name="klucz" value={klucz} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pola.map((p) => (
          <div key={p.pole}>
            <label className="etykieta" htmlFor={`${klucz}-${p.pole}`}>{p.etykieta}{p.jednostka ? ` [${p.jednostka}]` : ""}</label>
            {p.opcje ? (
              <select id={`${klucz}-${p.pole}`} name={p.pole} className="pole" defaultValue={pole(wartosci[p.pole])}>
                <option value="">— do weryfikacji —</option>
                {p.opcje.map((o) => <option key={o.wartosc} value={o.wartosc}>{o.etykieta}</option>)}
              </select>
            ) : (
              <input id={`${klucz}-${p.pole}`} name={p.pole} inputMode="decimal" className="pole" defaultValue={pole(wartosci[p.pole])} placeholder="do weryfikacji" />
            )}
          </div>
        ))}
      </div>
      <div>
        <label className="etykieta" htmlFor={`${klucz}-notatka`}>Źródło / uzasadnienie (np. norma, dokument, przypadki z montaży)</label>
        <input id={`${klucz}-notatka`} name="notatka" className="pole" maxLength={500} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="przycisk-drugi" disabled={trwa}>{trwa ? "Zapisywanie…" : "Zapisz jako szkic do zatwierdzenia"}</button>
        <Komunikat s={s} />
      </div>
    </FormularzBezResetu>
  );
}

/** Jeden przycisk akcji (zatwierdź / odrzuć / wycofaj) z ukrytymi polami i komunikatem. */
export function PrzyciskAkcji({ akcja, ukryte, etykieta, drugi, potwierdzenie }: { akcja: Akcja; ukryte: Record<string, string>; etykieta: string; drugi?: boolean; potwierdzenie?: string }) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wyslij} stan={s} className="inline-flex flex-wrap items-center gap-2" onSubmit={(e) => { if (potwierdzenie && !window.confirm(potwierdzenie)) e.preventDefault(); }}>
      {Object.entries(ukryte).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={drugi ? "przycisk-drugi" : "przycisk"} disabled={trwa}>{trwa ? "…" : etykieta}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export interface PolaSchematu {
  id: string;
  nazwa: string;
  producent: string;
  kategorie: string[];
  produkty: string;
  ogrzewanie: string[];
  uklad: string;
  warunkiOpis: string;
  elementy: string;
  zrodloDokument: string;
  zrodloUrl: string;
  zrodloStrona: string;
  zrodloData: string;
  licencja: string;
  notatka: string;
}

/** Formularz schematu producenta (nowy albo edycja). Każdy zapis tworzy/zostawia SZKIC – wymaga ponownego zatwierdzenia. */
export function FormularzSchematu({ akcja, dane, kategorie, rodzaje, producenci = [] }: {
  akcja: Akcja; dane: PolaSchematu; kategorie: { slug: string; nazwa: string }[]; rodzaje: { w: string; e: string }[];
  /** Podpowiedź producentów z katalogu (datalist) – nazwa musi odpowiadać producentowi urządzeń (wielkość liter bez znaczenia). */
  producenci?: string[];
}) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  const id = dane.id || "nowy";
  return (
    <FormularzBezResetu action={wyslij} stan={s} className="karta space-y-4 p-5">
      <input type="hidden" name="id" value={dane.id} />
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="etykieta" htmlFor={`${id}-nazwa`}>Nazwa schematu</label><input id={`${id}-nazwa`} name="nazwa" className="pole" defaultValue={dane.nazwa} required maxLength={200} /></div>
        <div><label className="etykieta" htmlFor={`${id}-producent`}>Producent</label><input id={`${id}-producent`} name="producent" className="pole" defaultValue={dane.producent} required maxLength={120} list={`${id}-producenci`} autoComplete="off" />
          <datalist id={`${id}-producenci`}>{producenci.map((p) => <option key={p} value={p} />)}</datalist></div>
      </div>
      <fieldset>
        <legend className="etykieta">Kategorie urządzeń</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {kategorie.map((k) => (
            <label key={k.slug} className="inline-flex items-center gap-2"><input type="checkbox" name="kategorie" value={k.slug} defaultChecked={dane.kategorie.includes(k.slug)} className="h-4 w-4 accent-zar" />{k.nazwa}</label>
          ))}
        </div>
      </fieldset>
      <div><label className="etykieta" htmlFor={`${id}-produkty`}>Konkretne modele (slugi, po przecinku; puste = wszystkie modele producenta w kategoriach)</label><input id={`${id}-produkty`} name="produkty" className="pole" defaultValue={dane.produkty} /></div>
      <fieldset>
        <legend className="etykieta">Warunki stosowania – rodzaj ogrzewania (nic nie zaznaczone = dowolny)</legend>
        <div className="flex flex-wrap gap-x-4 text-sm">
          {[["grzejniki", "grzejniki"], ["podlogowka", "podłogówka"], ["mieszane", "grzejniki + podłogówka"]].map(([w, e]) => (
            <label key={w} className="inline-flex items-center gap-2"><input type="checkbox" name="ogrzewanie" value={w} defaultChecked={dane.ogrzewanie.includes(w)} className="h-4 w-4 accent-zar" />{e}</label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="etykieta" htmlFor={`${id}-uklad`}>Układ instalacji</label>
          <select id={`${id}-uklad`} name="uklad" className="pole" defaultValue={dane.uklad}><option value="">dowolny</option><option value="zamkniety">tylko zamknięty</option><option value="otwarty">tylko otwarty</option></select>
        </div>
        <div><label className="etykieta" htmlFor={`${id}-wopis`}>Warunki – opis</label><input id={`${id}-wopis`} name="warunkiOpis" className="pole" defaultValue={dane.warunkiOpis} /></div>
      </div>
      <div>
        <label className="etykieta" htmlFor={`${id}-elementy`}>Elementy (jeden w wierszu: rodzaj; ilość; opis; pojemność l – opcjonalnie; slug osprzętu narzuconego – opcjonalnie)</label>
        <textarea id={`${id}-elementy`} name="elementy" rows={6} className="pole font-mono text-xs" defaultValue={dane.elementy} placeholder="bufor; 1; bufor ciepła; 1000" />
        <p className="mt-1 text-xs text-pomocniczy">Rodzaje: {rodzaje.map((r) => `${r.w} (${r.e})`).join(", ")}. Pojemność tylko z dokumentu producenta.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <div className="md:col-span-2"><label className="etykieta" htmlFor={`${id}-dok`}>Dokument źródłowy producenta</label><input id={`${id}-dok`} name="zrodloDokument" className="pole" defaultValue={dane.zrodloDokument} placeholder="np. DTR, katalog schematów" /></div>
        <div><label className="etykieta" htmlFor={`${id}-str`}>Strona</label><input id={`${id}-str`} name="zrodloStrona" inputMode="numeric" className="pole" defaultValue={dane.zrodloStrona} /></div>
        <div><label className="etykieta" htmlFor={`${id}-data`}>Data dokumentu</label><input id={`${id}-data`} name="zrodloData" type="date" className="pole" defaultValue={dane.zrodloData} /></div>
        <div className="md:col-span-3"><label className="etykieta" htmlFor={`${id}-url`}>Adres dokumentu (URL)</label><input id={`${id}-url`} name="zrodloUrl" className="pole" defaultValue={dane.zrodloUrl} placeholder="https://…" /></div>
        <div>
          <label className="etykieta" htmlFor={`${id}-lic`}>Licencja grafiki</label>
          <select id={`${id}-lic`} name="licencja" className="pole" defaultValue={dane.licencja}><option value="CZERWONY">czerwony</option><option value="ZOLTY">żółty</option><option value="ZIELONY">zielony</option></select>
        </div>
      </div>
      <div><label className="etykieta" htmlFor={`${id}-notatka`}>Notatka</label><input id={`${id}-notatka`} name="notatka" className="pole" defaultValue={dane.notatka} maxLength={500} /></div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="przycisk-drugi" disabled={trwa}>{trwa ? "Zapisywanie…" : dane.id ? "Zapisz zmiany (wraca do szkicu)" : "Dodaj szkic schematu"}</button>
        <Komunikat s={s} />
      </div>
    </FormularzBezResetu>
  );
}
