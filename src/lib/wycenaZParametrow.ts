import "server-only";
import { dobierz } from "@/lib/dobor";
import { lokalizacja } from "@/lib/regiony/serwer";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { daneZParametrow, klasaZParametru, kominZParametru } from "@/lib/parametry";
import { zbudujZestaw } from "@/lib/zestawy";
import { rekomendowanyInstalator } from "@/lib/przydzialy/serwer";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { dozwoloneWRegionie, niedozwolone, type WynikPrzepisow } from "@/lib/antysmog/reguly";
import { schematyDoDoboru, wspolczynnikiDoboru } from "@/lib/silnik/serwer";

type SP = Record<string, string | string[] | undefined>;

/** Kategorie rekomendowane w wyniku doboru, w kolejności preferencji (pompa przy niskiej temperaturze zasilania). */
export const KATEGORIE_WYNIKU = ["pompa-ciepla-powietrze-woda", "kociol-pellet", "kociol-zgazowujacy-drewno"] as const;

/** Wynik doboru i zestaw z parametrów adresu (stawki, dotacje i przepisy z bazy) – wspólne dla strony wyniku i PDF z wyceną. */
export async function wycenaZParametrow(sp: SP) {
  const teraz = new Date();
  const dane = daneZParametrow(sp);
  const [wsp, schematy, katalog] = await Promise.all([wspolczynnikiDoboru(), schematyDoDoboru(), pobierzKatalog()]);
  const wynik = dobierz(dane, wsp);
  const lok = await lokalizacja(dane.kodPocztowy);
  const woj = lok?.wojewodztwo ?? "";
  const powiat = lok?.powiat ?? "";
  const [regulaDotacji, przepisy] = await Promise.all([regulaDotacjiNaDzien(teraz), regulyAntysmogowe(lok ? woj : null)]);

  // Przepisy antysmogowe dla kategorii z wyniku: niedozwolonych nie rekomendujemy (widoczne tylko z ostrzeżeniem).
  const przepisyKategorii = Object.fromEntries(
    KATEGORIE_WYNIKU.map((k) => [k, dozwoloneWRegionie({ kategoria: k }, przepisy, lok ? woj : null, lok?.gmina, teraz)]),
  ) as Record<string, WynikPrzepisow>;
  const domyslne = wynik.temperaturaZasilania === "W35" ? KATEGORIE_WYNIKU : (["kociol-pellet", "pompa-ciepla-powietrze-woda", "kociol-zgazowujacy-drewno"] as const);
  const rekomendowana = domyslne.find((k) => przepisyKategorii[k].status !== "niedozwolone") ?? null;
  const wybrana = typeof sp.kat === "string" && katalog.kategoria(sp.kat) ? sp.kat : rekomendowana ?? domyslne[0];

  const klasa = klasaZParametru(sp);
  const komin = kominZParametru(sp);
  const inst = lok ? await rekomendowanyInstalator(woj, powiat, wybrana) : null;
  const stawki = await stawkiDoWyceny(lok ? woj : null, inst?.id);
  // Dochodu nie czytamy z adresu: szacunek z dochodem liczy przeglądarka (SzacunekDotacjiDoboru).
  // Moc do weryfikacji (brak zatwierdzonych współczynników) → bez automatycznego zestawu.
  const zestaw = wynik.mocKw == null ? null : zbudujZestaw({
    kategoria: wybrana, mocKw: wynik.mocKw, klasa, woj, powiat, komin, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa, stawki,
    regulaDotacji, data: teraz, schematy, ogrzewanie: dane.ogrzewanie, cwuZasobnikL: wynik.cwu.zasobnikL, katalog,
    dozwolony: (p) => !niedozwolone(dozwoloneWRegionie({ kategoria: p.kategoria, ekoprojekt: p.ekoprojekt }, przepisy, lok ? woj : null, lok?.gmina, teraz)),
  });
  // Przepisy dla konkretnego urządzenia (np. wymóg ekoprojektu), a bez zestawu – dla kategorii.
  const przepisyWybranej = zestaw
    ? dozwoloneWRegionie({ kategoria: wybrana, ekoprojekt: zestaw.produkt.ekoprojekt }, przepisy, lok ? woj : null, lok?.gmina, teraz)
    : dozwoloneWRegionie({ kategoria: wybrana }, przepisy, lok ? woj : null, lok?.gmina, teraz);
  return { dane, wynik, lok, wybrana, rekomendowana, klasa, komin, woj, powiat, inst, zestaw, przepisyKategorii, przepisyWybranej, regulaDotacji, katalog };
}
