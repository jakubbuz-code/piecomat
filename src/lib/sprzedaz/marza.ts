/**
 * Raport marży per zamówienie klienta (sekcja 14). Dokładnie na Decimal, każda suma zaokrąglona raz do grosza
 * (ROUND_HALF_UP). Brak którejkolwiek ceny = null („do weryfikacji”) – nie pokazujemy zaniżonej ani zawyżonej marży.
 */
import { Prisma } from "@/generated/prisma/browser";

const Decimal = Prisma.Decimal;
type Dec = InstanceType<typeof Decimal>;
type Liczba = number | string | Dec;
const D = (v: Liczba) => new Decimal(v);
const grosz = (v: Dec) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export interface PozycjaMarzy {
  ilosc: Liczba;
  cenaBrutto: Liczba;
  cenaNetto: Liczba | null;
  vatProc: Liczba | null;
  cenaZakupuNetto: Liczba | null;
}

export interface RaportMarzy {
  /** Kwoty w złotych jako tekst dziesiętny (np. „1234.50”) – bez float. null = do weryfikacji. */
  sprzedazBrutto: string;
  sprzedazNetto: string | null;
  zakupNetto: string | null;
  marzaNetto: string | null;
  marzaProc: string | null;
  zrodloZakupu: "zamowienie_hurtowni" | "cennik" | null;
  braki: string[];
}

/** Netto jednostkowe: z cennika, a gdy brak – z brutto i stawki VAT (dokładnie, bez zaokrąglania pośredniego). */
function nettoJednostkowe(p: PozycjaMarzy): Dec | null {
  if (p.cenaNetto != null) return D(p.cenaNetto);
  if (p.vatProc == null) return null;
  return D(p.cenaBrutto).times(100).div(D(100).plus(p.vatProc));
}

/**
 * zakupZHurtowni: suma netto rzeczywistego zamówienia w hurtowni (gdy jest i ma wszystkie ceny) – ma pierwszeństwo
 * przed migawką cen zakupu z chwili zamówienia.
 */
export function raportMarzy(pozycje: PozycjaMarzy[], zakupZHurtowni: Liczba | null = null): RaportMarzy {
  const braki: string[] = [];
  const brutto = grosz(pozycje.reduce((s, p) => s.plus(D(p.ilosc).times(p.cenaBrutto)), D(0)));
  let netto: Dec | null = D(0);
  for (const p of pozycje) {
    const n = nettoJednostkowe(p);
    if (n == null) { netto = null; break; }
    netto = netto.plus(D(p.ilosc).times(n));
  }
  if (netto == null) braki.push("cena sprzedaży netto (brak stawki VAT)");
  let zakup: Dec | null = null;
  let zrodloZakupu: RaportMarzy["zrodloZakupu"] = null;
  if (zakupZHurtowni != null) {
    zakup = D(zakupZHurtowni);
    zrodloZakupu = "zamowienie_hurtowni";
  } else if (pozycje.length && pozycje.every((p) => p.cenaZakupuNetto != null)) {
    zakup = pozycje.reduce((s, p) => s.plus(D(p.ilosc).times(p.cenaZakupuNetto!)), D(0));
    zrodloZakupu = "cennik";
  } else {
    braki.push("cena zakupu");
  }
  const nettoG = netto == null ? null : grosz(netto);
  const zakupG = zakup == null ? null : grosz(zakup);
  const marza = nettoG != null && zakupG != null ? nettoG.minus(zakupG) : null;
  const proc = marza != null && nettoG != null && !nettoG.isZero() ? marza.times(100).div(nettoG).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : null;
  return {
    sprzedazBrutto: brutto.toFixed(2),
    sprzedazNetto: nettoG?.toFixed(2) ?? null,
    zakupNetto: zakupG?.toFixed(2) ?? null,
    marzaNetto: marza?.toFixed(2) ?? null,
    marzaProc: proc?.toFixed(2) ?? null,
    zrodloZakupu,
    braki,
  };
}

const zl = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** „1234.50” → „1 234,50 zł”; null → „do weryfikacji”. */
export const kwotaRaportu = (v: string | null) => (v == null ? "do weryfikacji" : zl.format(v as unknown as number));
