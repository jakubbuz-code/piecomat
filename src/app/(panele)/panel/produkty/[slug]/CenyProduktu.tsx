import Link from "next/link";
import { db } from "@/lib/db";
import { dataGodzina, kwota } from "@/lib/format";
import { cenaProduktu } from "@/lib/hurtownie/serwer";
import { kwotaDokladna, roznicaDoGrosza } from "@/lib/hurtownie/ceny";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { WykresCen, type PunktCeny } from "@/components/panel/ceny/WykresCen";
import { zapiszIdentyfikatory } from "../../ceny/akcje";

/** Karta produktu w panelu: identyfikatory do cenników, cena sprzedaży wg sekcji 6, historia cen (wykres + tabela). */
export async function CenyProduktu({ produktId, slug, ean, kodProducenta }: { produktId: string; slug: string; ean: string | null; kodProducenta: string | null }) {
  const [ceny, wynik] = await Promise.all([
    db().cena.findMany({ where: { produktId }, orderBy: [{ obowiazujeOd: "asc" }, { utworzono: "asc" }], take: 500, include: { import: { select: { id: true, plikNazwa: true } } } }),
    cenaProduktu(produktId),
  ]);
  // Seria = źródło (każda hurtownia osobno: zakup netto; cena z panelu: brutto).
  const serie = new Map<string, string>();
  const poDacie = new Map<string, PunktCeny>();
  for (const c of ceny) {
    const klucz = c.hurtowniaId ? `h_${c.hurtowniaId}` : "panel";
    const wartosc = c.hurtowniaId ? c.zakupNetto?.toNumber() ?? null : c.sprzedazBrutto?.toNumber() ?? null;
    if (wartosc == null) continue;
    serie.set(klucz, c.hurtowniaId ? `${c.zrodlo} – zakup netto` : "cena z panelu – brutto");
    const d = dzienWarszawa(c.obowiazujeOd); // RRRR-MM-DD w czasie polskim
    poDacie.set(d, { ...(poDacie.get(d) ?? { data: d }), [klucz]: wartosc }); // ta sama data i źródło: ostatni wpis
  }
  const punkty = [...poDacie.values()];
  const malejaco = [...ceny].reverse();

  return (
    <>
      <Sekcja tytul="Identyfikatory do cenników hurtowni" opis="Import dopasowuje wiersze cennika: EAN → kod producenta → ręczne powiązanie.">
        <div className="karta p-5">
          <FormularzAkcji akcja={zapiszIdentyfikatory.bind(null, slug)} przycisk="Zapisz identyfikatory" className="flex flex-wrap items-end gap-3">
            <div><label className="etykieta" htmlFor="id-ean">EAN (GTIN)</label><input id="id-ean" name="ean" inputMode="numeric" className="pole w-56" defaultValue={ean ?? ""} placeholder="brak danych" /></div>
            <div><label className="etykieta" htmlFor="id-kod">Kod producenta</label><input id="id-kod" name="kodProducenta" className="pole w-56" defaultValue={kodProducenta ?? ""} placeholder="brak danych" maxLength={80} /></div>
          </FormularzAkcji>
        </div>
      </Sekcja>

      <Sekcja tytul="Cena sprzedaży (sekcja 6)" opis="Hurtownia + marża + VAT → gdy brak cennika hurtowni: cena z panelu → „wycena po kontakcie”.">
        <div className="karta p-5 text-sm">
          {!wynik || wynik.brutto == null ? (
            <>
              <p className="font-naglowek text-2xl font-extrabold">{kwota(null)} {wynik?.demo && <Demo />}</p>
              <p className="mt-1 text-pomocniczy">{wynik && "powod" in wynik ? wynik.powod : ""}</p>
              {wynik?.zakupNetto != null && <p className="mt-1">Najniższa aktualna cena zakupu netto: {kwotaDokladna(wynik.zakupNetto)} ({wynik.zrodlo}). <Link className="link" href="/panel/ceny/marze">Ustaw marżę i VAT</Link></p>}
            </>
          ) : (
            <>
              <p className="font-naglowek text-2xl font-extrabold">{kwotaDokladna(wynik.brutto)} <span className="text-sm font-normal text-pomocniczy">brutto (szacunek)</span> {wynik.demo && <Demo />}</p>
              <p className="mt-1 text-pomocniczy">{wynik.opis}</p>
              {wynik.zakupNetto != null && wynik.netto != null && (
                <p className="mt-1">Zakup netto {kwotaDokladna(wynik.zakupNetto)} · sprzedaż netto {kwotaDokladna(wynik.netto)} · marża kwotowo {kwotaDokladna(roznicaDoGrosza(wynik.netto, wynik.zakupNetto))}</p>
              )}
            </>
          )}
        </div>
      </Sekcja>

      <Sekcja tytul="Historia cen" opis="Każdy import i każda zmiana to nowy wiersz – nic nie jest nadpisywane.">
        {ceny.length === 0 ? <p className="text-sm text-pomocniczy">Brak cen w historii.</p> : (
          <>
            {punkty.length > 0 && <div className="karta mb-4 p-4"><WykresCen dane={punkty} serie={[...serie].map(([klucz, nazwa]) => ({ klucz, nazwa }))} /></div>}
            <Tabela naglowki={["Obowiązuje od", "Źródło", "Zakup netto", "Sprzedaż brutto (panel)", "Dostępność", "Import / autor"]}>
              {malejaco.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2">{dataGodzina(c.obowiazujeOd)}</td>
                  <td className="px-4 py-2">{c.zrodlo} {c.demo && <Demo />}</td>
                  <td className="px-4 py-2">{c.zakupNetto == null ? "–" : kwotaDokladna(c.zakupNetto.toNumber())}</td>
                  <td className="px-4 py-2">{c.sprzedazBrutto == null ? "–" : kwotaDokladna(c.sprzedazBrutto.toNumber())}</td>
                  <td className="px-4 py-2">{c.dostepnosc ?? "–"}</td>
                  <td className="px-4 py-2">{c.import ? <Link className="link" href={`/panel/ceny/importy/${c.import.id}`}>{c.import.plikNazwa}</Link> : c.autor ?? "–"}</td>
                </tr>
              ))}
            </Tabela>
          </>
        )}
      </Sekcja>
    </>
  );
}
