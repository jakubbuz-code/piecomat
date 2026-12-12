import { DOMYSLNA_WAZNOSC_GODZIN } from "@/lib/gdzieKupic/oferty";

export const etykietaRodzaju: Record<string, string> = { FEED_XML: "feed XML", FEED_CSV: "feed CSV", CENEO_API: "Ceneo API (atrapa)", RECZNE: "ręczne" };

/** Pola formularza źródła ofert (dodanie i edycja). */
export function PolaZrodla({ z }: { z?: { sklep: string; rodzaj: string; adresFeedu: string | null; szablonLinku: string | null; program: string | null; waznoscGodzin: number; notatka: string | null } }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div><label className="etykieta" htmlFor="z-sklep">Nazwa sklepu (widoczna dla klientów)</label><input id="z-sklep" name="sklep" className="pole" defaultValue={z?.sklep} required maxLength={80} /></div>
      <div><label className="etykieta" htmlFor="z-rodzaj">Rodzaj źródła</label>
        <select id="z-rodzaj" name="rodzaj" className="pole" defaultValue={z?.rodzaj ?? "FEED_XML"}>
          <option value="FEED_XML">Feed XML (Ceneo / Google Merchant)</option>
          <option value="FEED_CSV">Feed CSV</option>
          <option value="CENEO_API">Ceneo API (czeka na klucz)</option>
          <option value="RECZNE">Ręczne / pokazowe</option>
        </select></div>
      <div className="md:col-span-2"><label className="etykieta" htmlFor="z-adres">Adres feedu (https, opcjonalnie – do automatycznego pobierania)</label><input id="z-adres" name="adresFeedu" className="pole" defaultValue={z?.adresFeedu ?? ""} placeholder="https://sklep.pl/feed/ceneo.xml" /></div>
      <div className="md:col-span-2"><label className="etykieta" htmlFor="z-szablon">Szablon linku partnerskiego (opcjonalnie)</label><input id="z-szablon" name="szablonLinku" className="pole" defaultValue={z?.szablonLinku ?? ""} placeholder="https://siec-partnerska.pl/klik?id=…&url={url}" />
        <p className="mt-1 text-xs text-pomocniczy">{"{url}"} = adres oferty zakodowany, {"{url_surowy}"} = bez kodowania, {"{klik}"} = identyfikator kliknięcia (subID – do parowania konwersji z raportu sklepu/sieci). Puste = adres z feedu bez zmian (gdy sklep daje już linki z Twoim identyfikatorem).</p></div>
      <div><label className="etykieta" htmlFor="z-program">Program / sieć partnerska</label><input id="z-program" name="program" className="pole" defaultValue={z?.program ?? ""} placeholder="np. umowa bezpośrednia" /></div>
      <div><label className="etykieta" htmlFor="z-waznosc">Oferta znika po (godzinach bez aktualizacji; domyślnie {DOMYSLNA_WAZNOSC_GODZIN} h – do decyzji właściciela)</label><input id="z-waznosc" name="waznoscGodzin" type="number" min={1} className="pole" defaultValue={z?.waznoscGodzin ?? DOMYSLNA_WAZNOSC_GODZIN} required /></div>
      <div className="md:col-span-2"><label className="etykieta" htmlFor="z-notatka">Notatka (warunki umowy, kontakt)</label><textarea id="z-notatka" name="notatka" className="pole" rows={2} defaultValue={z?.notatka ?? ""} maxLength={500} /></div>
    </div>
  );
}
