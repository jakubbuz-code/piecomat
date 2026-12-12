import "server-only";
import { wycenaZParametrow } from "@/lib/wycenaZParametrow";
import { wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { pdfKartyDomu } from "@/lib/pdf/kartaDomu";
import { etykietyZrodel } from "@/lib/silnik/wspolczynniki";
import { produktyPrzewodnika } from "@/components/strona/produktyPrzewodnika";
import { ETYKIETY_PRIORYTETU, odpowiedziZParametrow, parametryZOdpowiedzi, propozycje, zakresMocy, type Odpowiedzi } from "@/components/strona/przewodnikLogika";

type SP = Record<string, string | string[] | undefined>;

/** Odpowiedzi przewodnika z adresu albo null (niepełne). */
export const odpowiedziKarty = (sp: SP): Odpowiedzi | null => odpowiedziZParametrow(sp);

/** Linki karty domu: powrót do przewodnika z odpowiedziami i zapytanie o oględziny z tymi samymi danymi. */
export function linkiKarty(o: Odpowiedzi, adres: string) {
  const q = parametryZOdpowiedzi(o).toString();
  return {
    powrot: `${adres}/?${q}#przewodnik`,
    ogledziny: `${adres}/zapytanie?${q}&zrodlo=karta-domu`,
    pdf: `${adres}/api/karta-domu?${q}`,
    parametry: q,
  };
}

/** PDF karty domu z odpowiedzi przewodnika (te same liczby co na stronie: silnik doboru i katalog). */
export async function zbudujKarteDomu(o: Odpowiedzi, adres: string): Promise<Uint8Array> {
  const l = linkiKarty(o, adres);
  const sp = Object.fromEntries(new URLSearchParams(l.parametry));
  const [d, wsp, { produkty }] = await Promise.all([wycenaZParametrow(sp), wspolczynnikiDoboru(), produktyPrzewodnika()]);
  const zakres = zakresMocy(wsp, o, d.wynik);
  const lista = d.wynik.mocKw == null ? [] : propozycje(produkty, d.wynik.mocKw, o.priorytet);
  return pdfKartyDomu({
    d, zakres, propozycje: lista, priorytet: o.priorytet ? ETYKIETY_PRIORYTETU[o.priorytet] : null, nowyDom: o.teraz === "brak",
    linkPowrotny: l.powrot, linkOgledzin: l.ogledziny, zrodloWskaznikow: etykietyZrodel[wsp.zrodla["dobor.wskazniki_w_m2"] ?? "brak"],
  });
}
