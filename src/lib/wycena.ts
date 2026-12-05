import { stawkiInstalatorow, stawkiRegionalne, pozycjePrac, type KluczPracy, type Stawka } from "@/lib/demo/cenniki";

export interface WynikStawki { kwota: number | null; czyj: string }

/**
 * Kolejność (sekcja 9): instalator-powiat → instalator-województwo → instalator-ogólna → regionalny (powiat → województwo) → wycena po kontakcie.
 */
export function stawka(pozycja: KluczPracy, woj: string, powiat: string, instalatorId?: string | null, nazwaInstalatora?: string): WynikStawki {
  const s = (lista: Stawka[], f: (x: Stawka) => boolean) => lista.find((x) => x.pozycja === pozycja && x.kwota != null && f(x));
  if (instalatorId) {
    const wlasne = stawkiInstalatorow.filter((x) => x.instalatorId === instalatorId);
    const t =
      s(wlasne, (x) => x.zakres.powiat === powiat && x.zakres.woj === woj) ??
      s(wlasne, (x) => !x.zakres.powiat && x.zakres.woj === woj) ??
      s(wlasne, (x) => !x.zakres.woj);
    if (t) return { kwota: t.kwota, czyj: `cennik instalatora${nazwaInstalatora ? ` ${nazwaInstalatora}` : ""}` };
  }
  const r =
    s(stawkiRegionalne, (x) => x.zakres.powiat === powiat && x.zakres.woj === woj) ??
    s(stawkiRegionalne, (x) => !x.zakres.powiat && x.zakres.woj === woj);
  if (r) return { kwota: r.kwota, czyj: r.zakres.powiat ? `cennik regionalny (powiat ${powiat})` : `cennik regionalny (${woj})` };
  return { kwota: null, czyj: "brak cennika – wycena po kontakcie" };
}

export const nazwaPracy = (k: KluczPracy) => pozycjePrac.find((p) => p.klucz === k)?.nazwa ?? k;
