"use client";

import { useActionState } from "react";
import { Komunikat, type StanCennika } from "@/components/panel/cenniki/FormularzStawek";
import { DO_UZUPELNIENIA, etykietyPoziomow, poziomy, type DaneRegulyDotacji } from "@/lib/dotacje/reguly";
import { etykietyPaliw, paliwa, type TrescRegulyAntysmogowej } from "@/lib/antysmog/reguly";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

type Akcja = (s: StanCennika, f: FormData) => Promise<StanCennika>;
const pole = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

/** Formularz reguł Czyste Powietrze – zapis zawsze jako nowa wersja. */
export function FormularzDotacji({ akcja, dane, od, do: doDnia, kategorie, klucz }: {
  akcja: Akcja; dane: DaneRegulyDotacji; od: string; do: string; kategorie: { slug: string; nazwa: string }[]; klucz: string;
}) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wyslij} stan={s} className="space-y-6" key={klucz}>
      <div className="karta grid gap-4 p-5 md:grid-cols-2">
        <div><label className="etykieta" htmlFor="obowiazujeOd">Obowiązuje od</label><input id="obowiazujeOd" name="obowiazujeOd" type="date" className="pole" defaultValue={od} /></div>
        <div><label className="etykieta" htmlFor="obowiazujeDo">Obowiązuje do (wyłącznie)</label><input id="obowiazujeDo" name="obowiazujeDo" type="date" className="pole" defaultValue={doDnia} /></div>
        <div className="md:col-span-2"><label className="etykieta" htmlFor="zrodloUrl">Źródło (dokument NFOŚiGW, adres)</label><input id="zrodloUrl" name="zrodloUrl" className="pole" defaultValue={dane.zrodloUrl ?? ""} placeholder="https://…" /></div>
      </div>

      <fieldset className="karta p-5">
        <legend className="px-1 font-naglowek text-lg font-bold">Progi dochodowe (zł miesięcznie)</legend>
        <p className="mt-1 text-sm text-pomocniczy">Maksymalny dochód dla poziomu. Puste = {DO_UZUPELNIENIA}.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-xs tracking-wide text-pomocniczy uppercase"><tr><th className="py-2">Poziom</th><th className="py-2">Gospodarstwo wieloosobowe (na osobę)</th><th className="py-2">Gospodarstwo jednoosobowe</th></tr></thead>
            <tbody>
              {poziomy.map((p) => (
                <tr key={p} className="border-t border-ramka">
                  <td className="py-2 pr-3 font-semibold">{etykietyPoziomow[p]}</td>
                  <td className="py-2 pr-3"><input aria-label={`Próg ${etykietyPoziomow[p]}, wieloosobowe`} name={`prog_${p}_w`} inputMode="decimal" className="pole" defaultValue={pole(dane.progi[p].maksDochodWieloosobowe)} placeholder="do uzupełnienia" /></td>
                  <td className="py-2"><input aria-label={`Próg ${etykietyPoziomow[p]}, jednoosobowe`} name={`prog_${p}_j`} inputMode="decimal" className="pole" defaultValue={pole(dane.progi[p].maksDochodJednoosobowe)} placeholder="do uzupełnienia" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <fieldset className="karta p-5">
        <legend className="px-1 font-naglowek text-lg font-bold">Kwoty maksymalne per kategoria źródła</legend>
        <p className="mt-1 text-sm text-pomocniczy">Kwota maks. (zł) i intensywność (% kosztów) dla każdego poziomu. Puste = {DO_UZUPELNIENIA}; klient zobaczy „do weryfikacji”. Kotły gazowe i (od 1.01.2027) ogrzewanie elektryczne inne niż pompy ciepła są niekwalifikowane niezależnie od wpisów.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="text-xs tracking-wide text-pomocniczy uppercase">
              <tr><th className="py-2">Kategoria</th>{poziomy.map((p) => <th key={p} className="py-2" colSpan={2}>{etykietyPoziomow[p]}: kwota maks. / %</th>)}<th className="py-2">Wymaga ZUM</th></tr>
            </thead>
            <tbody>
              {kategorie.map((k) => (
                <tr key={k.slug} className="border-t border-ramka">
                  <td className="py-2 pr-3 font-semibold">{k.nazwa}</td>
                  {poziomy.map((p) => (
                    <td key={p} colSpan={2} className="py-2 pr-3">
                      <div className="flex gap-1.5">
                        <input aria-label={`${k.nazwa}: kwota maks., poziom ${etykietyPoziomow[p]}`} name={`kwota_${k.slug}_${p}`} inputMode="decimal" className="pole min-w-0" defaultValue={pole(dane.kwoty[k.slug]?.[p].kwotaMax)} placeholder="zł" />
                        <input aria-label={`${k.nazwa}: intensywność %, poziom ${etykietyPoziomow[p]}`} name={`proc_${k.slug}_${p}`} inputMode="decimal" className="pole w-20 min-w-0" defaultValue={pole(dane.kwoty[k.slug]?.[p].procentKosztow)} placeholder="%" />
                      </div>
                    </td>
                  ))}
                  <td className="py-2 text-center"><input aria-label={`${k.nazwa}: wymaga listy ZUM`} type="checkbox" name={`zum_${k.slug}`} defaultChecked={dane.wymagaListyZum.includes(k.slug)} className="h-5 w-5 accent-zar" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <fieldset className="karta space-y-4 p-5">
        <legend className="px-1 font-naglowek text-lg font-bold">Wymagania i flagi</legend>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="bezMontazu" defaultChecked={dane.zestawBezMontazuKwalifikowany} className="mt-1 h-5 w-5 accent-zar" />
          <span><span className="font-semibold">Zestaw bez montażu kwalifikowalny do dotacji</span><span className="block text-sm text-pomocniczy">Domyślnie nie (specyfikacja). Zaznacz tylko na podstawie dokumentów programu.</span></span>
        </label>
        <div><label className="etykieta" htmlFor="inneWymagania">Inne wymagania (opis)</label><textarea id="inneWymagania" name="inneWymagania" rows={3} className="pole" defaultValue={dane.inneWymagania ?? ""} placeholder={DO_UZUPELNIENIA} /></div>
        <div><label className="etykieta" htmlFor="notatka">Notatka do wersji</label><input id="notatka" name="notatka" className="pole" maxLength={500} placeholder="np. aktualizacja wg ogłoszenia z …" /></div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button className="przycisk" disabled={trwa}>{trwa ? "Zapisuję…" : "Zapisz jako nową wersję"}</button>
        <Komunikat s={s} />
      </div>
    </FormularzBezResetu>
  );
}

/** Formularz reguły antysmogowej: dodanie (bez grupy) albo nowa wersja istniejącej reguły. */
export function FormularzPrzepisow({ akcja, grupa, tresc, od, do: doDnia, wojewodztwa, kategorie, region }: {
  akcja: Akcja; grupa?: string; tresc: TrescRegulyAntysmogowej; od: string; do: string;
  wojewodztwa: { id: string; nazwa: string }[]; kategorie: { slug: string; nazwa: string }[]; region?: string;
}) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wyslij} stan={s} className="karta space-y-5 p-5" key={grupa ?? "nowa"}>
      {grupa ? (
        <><input type="hidden" name="grupa" value={grupa} /><p className="text-sm">Region: <strong>{region}</strong> (stały w obrębie reguły – zapis utworzy nową wersję)</p></>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="etykieta" htmlFor="wojewodztwoId">Województwo</label>
            <select id="wojewodztwoId" name="wojewodztwoId" className="pole" defaultValue="">
              <option value="" disabled>Wybierz</option>
              {wojewodztwa.map((w) => <option key={w.id} value={w.id}>{w.nazwa}</option>)}
            </select>
          </div>
          <div>
            <label className="etykieta" htmlFor="gmina">Gmina (wyjątek gminny – opcjonalnie)</label>
            <input id="gmina" name="gmina" className="pole" placeholder="puste = całe województwo" />
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div><label className="etykieta" htmlFor="pOd">Obowiązuje od</label><input id="pOd" name="obowiazujeOd" type="date" className="pole" defaultValue={od} /></div>
        <div><label className="etykieta" htmlFor="pDo">Obowiązuje do (wyłącznie)</label><input id="pDo" name="obowiazujeDo" type="date" className="pole" defaultValue={doDnia} /></div>
        <div><label className="etykieta" htmlFor="nazwaUchwaly">Uchwała (nazwa / numer)</label><input id="nazwaUchwaly" name="nazwaUchwaly" className="pole" defaultValue={tresc.nazwaUchwaly ?? ""} placeholder="do uzupełnienia" /></div>
        <div><label className="etykieta" htmlFor="pZrodlo">Źródło (adres)</label><input id="pZrodlo" name="zrodloUrl" className="pole" defaultValue={tresc.zrodloUrl ?? ""} placeholder="https://…" /></div>
      </div>
      <fieldset>
        <legend className="etykieta">Zakazane paliwa</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {paliwa.map((p) => (
            <label key={p} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name={`paliwo_${p}`} defaultChecked={tresc.zakazanePaliwa.includes(p)} className="h-5 w-5 accent-zar" />{etykietyPaliw[p]}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="etykieta">Zakazane kategorie urządzeń</legend>
        <div className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
          {kategorie.map((k) => (
            <label key={k.slug} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name={`kat_${k.slug}`} defaultChecked={tresc.zakazaneKategorie.includes(k.slug)} className="h-5 w-5 accent-zar" />{k.nazwa}</label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="etykieta" htmlFor="ekoprojekt">Kotły na paliwo stałe muszą spełniać ekoprojekt</label>
          <select id="ekoprojekt" name="ekoprojekt" className="pole" defaultValue={tresc.wymagaEkoprojektu == null ? "" : tresc.wymagaEkoprojektu ? "tak" : "nie"}>
            <option value="">nie określono</option><option value="tak">tak</option><option value="nie">nie</option>
          </select>
        </div>
        <div><label className="etykieta" htmlFor="wymaganaKlasa">Wymagana klasa (opis z uchwały)</label><input id="wymaganaKlasa" name="wymaganaKlasa" className="pole" defaultValue={tresc.wymaganaKlasa ?? ""} placeholder="do uzupełnienia" /></div>
      </div>
      <div><label className="etykieta" htmlFor="pOpis">Opis dla klienta</label><textarea id="pOpis" name="opis" rows={3} className="pole" defaultValue={tresc.opis ?? ""} placeholder="do uzupełnienia" /></div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="przycisk" disabled={trwa}>{trwa ? "Zapisuję…" : grupa ? "Zapisz nową wersję" : "Dodaj regułę"}</button>
        <Komunikat s={s} />
      </div>
    </FormularzBezResetu>
  );
}
