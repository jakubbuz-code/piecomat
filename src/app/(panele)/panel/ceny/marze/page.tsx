import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { data, dataGodzina } from "@/lib/format";
import { ETYKIETY_ZAKRESU } from "@/lib/hurtownie/ceny";
import { stawkaVat } from "@/lib/hurtownie/serwer";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { DoWeryfikacji } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { dodajRegule, zapiszVat } from "../akcje";

export default async function Marze() {
  if (!bazaDostepna()) notFound();
  const [vat, reguly, kategorie, producenci] = await Promise.all([
    stawkaVat(),
    db().regulaMarzy.findMany({ orderBy: [{ obowiazujeOd: "desc" }, { utworzono: "desc" }], take: 300, include: { kategoria: { select: { nazwa: true } }, producent: { select: { nazwa: true } }, produkt: { select: { slug: true, model: true } } } }),
    db().kategoria.findMany({ orderBy: { nazwa: "asc" }, select: { slug: true, nazwa: true } }),
    db().producent.findMany({ orderBy: { nazwa: "asc" }, select: { nazwa: true } }),
  ]);
  const teraz = new Date();
  // Obowiązujący wiersz dla każdego celu: najnowszy z datą ≤ teraz; remis dat → nowszy wpis (utworzono) –
  // ta sama reguła co w wybierzMarze (lista posortowana malejąco po obowiazujeOd, potem po utworzono).
  const aktualne = new Set<string>();
  const widziane = new Set<string>();
  for (const r of reguly) {
    const cel = `${r.zakres}:${r.produktId ?? r.producentId ?? r.kategoriaId ?? "*"}`;
    if (r.obowiazujeOd > teraz || widziane.has(cel)) continue;
    widziane.add(cel);
    aktualne.add(r.id);
  }
  const opisCelu = (r: (typeof reguly)[number]) => r.produkt ? `${r.produkt.model} (${r.produkt.slug})` : r.producent?.nazwa ?? r.kategoria?.nazwa ?? "wszystkie produkty";

  return (
    <>
      <Link href="/panel/ceny" className="link text-sm">← Ceny i import</Link>
      <div className="mt-3"><TytulPanelu tytul="Marże i VAT" opis="Cena sprzedaży z cennika hurtowni = zakup netto × (1 + marża) × (1 + VAT). Bez reguły marży albo bez stawki VAT: „wycena po kontakcie”." /></div>

      <Sekcja tytul="Stawka VAT do cen sprzedaży" opis="Wartość ustala właściciel / księgowość. Puste pole = do ustalenia.">
        <div className="karta p-5">
          <p className="mb-3 text-sm">Obecnie: {vat == null ? <DoWeryfikacji /> : <strong>{vat.toLocaleString("pl-PL")}%</strong>}</p>
          <FormularzAkcji akcja={zapiszVat} przycisk="Zapisz stawkę VAT" className="flex flex-wrap items-end gap-3">
            <div><label className="etykieta" htmlFor="vat">Stawka VAT (%)</label><input id="vat" name="vat" inputMode="decimal" className="pole w-40" defaultValue={vat ?? ""} placeholder="do ustalenia" /></div>
          </FormularzAkcji>
        </div>
      </Sekcja>

      <Sekcja tytul="Dodaj regułę marży" opis="Kolejność stosowania: produkt → producent → kategoria (własna, potem nadrzędna) → globalna. Zmiana = nowy wiersz z datą; puste pole marży wyłącza regułę dla wybranego zakresu.">
        <div className="karta p-5">
          <FormularzAkcji akcja={dodajRegule} przycisk="Zapisz regułę" className="space-y-3">
            <div className="grid gap-3 md:grid-cols-5">
              <div><label className="etykieta" htmlFor="m-zakres">Zakres</label>
                <select id="m-zakres" name="zakres" className="pole">{(["GLOBALNA", "KATEGORIA", "PRODUCENT", "PRODUKT"] as const).map((z) => <option key={z} value={z}>{ETYKIETY_ZAKRESU[z]}</option>)}</select></div>
              <div className="md:col-span-2"><label className="etykieta" htmlFor="m-cel">Kategoria (slug) / producent / produkt (slug)</label>
                <input id="m-cel" name="cel" className="pole" list="m-cele" placeholder="puste dla globalnej" /></div>
              <div><label className="etykieta" htmlFor="m-marza">Marża (%)</label><input id="m-marza" name="marza" inputMode="decimal" className="pole" placeholder="puste = wyłącz" /></div>
              <div><label className="etykieta" htmlFor="m-od">Obowiązuje od</label><input id="m-od" name="obowiazujeOd" type="date" className="pole" defaultValue={dzienWarszawa(teraz)} required /></div>
            </div>
            <div><label className="etykieta" htmlFor="m-notatka">Notatka (np. decyzja właściciela)</label><input id="m-notatka" name="notatka" className="pole" maxLength={300} /></div>
            <datalist id="m-cele">
              {kategorie.map((k) => <option key={k.slug} value={k.slug}>{`kategoria: ${k.nazwa}`}</option>)}
              {producenci.map((p) => <option key={p.nazwa} value={p.nazwa}>producent</option>)}
            </datalist>
          </FormularzAkcji>
        </div>
      </Sekcja>

      <Sekcja tytul="Reguły i historia">
        {reguly.length === 0 ? <p className="text-sm text-pomocniczy">Brak reguł marży – ceny sprzedaży z cenników hurtowni pokazują się jako „wycena po kontakcie”.</p> : (
          <Tabela naglowki={["Zakres", "Dotyczy", "Marża", "Obowiązuje od", "Status", "Autor", "Notatka"]}>
            {reguly.map((r) => (
              <tr key={r.id} className={aktualne.has(r.id) ? "" : "text-pomocniczy"}>
                <td className="px-4 py-2">{ETYKIETY_ZAKRESU[r.zakres]}</td>
                <td className="px-4 py-2">{opisCelu(r)}</td>
                <td className="px-4 py-2">{r.marzaProc == null ? "wyłączona" : `${r.marzaProc.toNumber().toLocaleString("pl-PL")}%`}</td>
                <td className="px-4 py-2">{data(r.obowiazujeOd)}</td>
                <td className="px-4 py-2">{aktualne.has(r.id) ? "obowiązuje" : r.obowiazujeOd > teraz ? "zaplanowana" : "historia"}</td>
                <td className="px-4 py-2">{r.autor}<br /><span className="text-xs">{dataGodzina(r.utworzono)}</span></td>
                <td className="px-4 py-2">{r.notatka ?? ""}</td>
              </tr>
            ))}
          </Tabela>
        )}
      </Sekcja>
    </>
  );
}
