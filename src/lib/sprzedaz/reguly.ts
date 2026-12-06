/**
 * Sprzedaż zestawów (etap 15, sekcje 11 i 14): czyste reguły bez bazy – statusy zamówienia klienta, przejścia,
 * opcje płatności (zaliczka / całość / dopłata), prawo odstąpienia 14 dni (czas polski) i dane dostawy.
 * Kwoty w groszach (Int); ceny jednostkowe jako Decimal (Prisma.Decimal, ROUND_HALF_UP).
 */
import { z } from "zod";
import { Prisma } from "@/generated/prisma/browser";
import { dodajDni, dzienWarszawa, koniecDniaWarszawa, poczatekDniaWarszawa } from "@/lib/czas";
import { mozeOplacic } from "@/lib/zapytania/przejscia";

const Decimal = Prisma.Decimal;
type Dec = InstanceType<typeof Decimal>;

export type StatusZamowieniaKlienta =
  | "OCZEKUJE_NA_PLATNOSC" | "ZALICZKA_OPLACONA" | "OPLACONE" | "ZAMOWIONE" | "WYSLANE" | "DOSTARCZONE"
  | "ODSTAPIENIE" | "ZWROT" | "REKLAMACJA" | "ANULOWANE";

export const ETYKIETY_ZAMOWIENIA_KLIENTA: Record<StatusZamowieniaKlienta, string> = {
  OCZEKUJE_NA_PLATNOSC: "czeka na płatność",
  ZALICZKA_OPLACONA: "zaliczka opłacona",
  OPLACONE: "opłacone",
  ZAMOWIONE: "zamówione w hurtowni",
  WYSLANE: "wysłane",
  DOSTARCZONE: "dostarczone",
  ODSTAPIENIE: "odstąpienie od umowy",
  ZWROT: "zwrot",
  REKLAMACJA: "reklamacja",
  ANULOWANE: "anulowane",
};

/** Kolejne kroki dla osi w strefie klienta. */
export const OS_ZAMOWIENIA: StatusZamowieniaKlienta[] = ["OCZEKUJE_NA_PLATNOSC", "OPLACONE", "ZAMOWIONE", "WYSLANE", "DOSTARCZONE"];

/**
 * Przejścia ustawiane ręcznie przez nadzór. Statusy płatności (ZALICZKA_OPLACONA, OPLACONE) ustawia wyłącznie księga
 * po powiadomieniu operatora; ZAMOWIONE – wysłanie zamówienia do hurtowni; ODSTAPIENIE – oświadczenie klienta.
 */
export const PRZEJSCIA_RECZNE: Record<StatusZamowieniaKlienta, StatusZamowieniaKlienta[]> = {
  OCZEKUJE_NA_PLATNOSC: ["ANULOWANE"],
  ZALICZKA_OPLACONA: ["ANULOWANE"],
  OPLACONE: ["ANULOWANE"],
  ZAMOWIONE: ["WYSLANE"],
  WYSLANE: ["DOSTARCZONE"],
  DOSTARCZONE: ["REKLAMACJA"],
  ODSTAPIENIE: ["ZWROT"],
  REKLAMACJA: ["DOSTARCZONE", "ZWROT"],
  ZWROT: [],
  ANULOWANE: [],
};

export type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };
const blad = (b: string) => ({ ok: false as const, blad: b });

/** Zmiana statusu przez nadzór. Anulowanie i zwrot wymagają wcześniejszego zwrotu wpłat (saldo 0). */
export function sprawdzZmianeStatusu(obecny: StatusZamowieniaKlienta, nowy: StatusZamowieniaKlienta, saldoGrosze: number): Wynik {
  if (!PRZEJSCIA_RECZNE[obecny].includes(nowy)) {
    return blad(`Nie można zmienić statusu z „${ETYKIETY_ZAMOWIENIA_KLIENTA[obecny]}” na „${ETYKIETY_ZAMOWIENIA_KLIENTA[nowy]}”.`);
  }
  if ((nowy === "ANULOWANE" || nowy === "ZWROT") && saldoGrosze !== 0) {
    return blad("Najpierw zwróć klientowi wpłaty (saldo zamówienia musi wynosić 0).");
  }
  return { ok: true };
}

/** Status po zaksięgowaniu wpłaty: tylko z etapów płatności; dalszych etapów księga nie cofa. */
export function statusPoWplacie(obecny: StatusZamowieniaKlienta, saldoGrosze: number, kwotaBruttoGrosze: number): StatusZamowieniaKlienta {
  if (obecny !== "OCZEKUJE_NA_PLATNOSC" && obecny !== "ZALICZKA_OPLACONA") return obecny;
  if (saldoGrosze >= kwotaBruttoGrosze) return "OPLACONE";
  return saldoGrosze > 0 ? "ZALICZKA_OPLACONA" : obecny;
}

// ───────── Opcje płatności ─────────

export type RodzajPlatnosci = "ZALICZKA" | "CALOSC" | "DOPLATA";
export interface OpcjaPlatnosci { rodzaj: RodzajPlatnosci; kwotaGrosze: number; opis: string }

/**
 * Co klient może teraz zapłacić. zaliczkaGrosze = parametr z panelu (null = zaliczka niedostępna – bez wartości domyślnej).
 * Zaliczka tylko przed pierwszą wpłatą i tylko mniejsza od całości; po wpłacie – dopłata reszty.
 */
export function opcjePlatnosci(o: { status: StatusZamowieniaKlienta; kwotaBruttoGrosze: number; saldoGrosze: number; zaliczkaGrosze: number | null }): OpcjaPlatnosci[] {
  if (o.status !== "OCZEKUJE_NA_PLATNOSC" && o.status !== "ZALICZKA_OPLACONA") return [];
  const reszta = o.kwotaBruttoGrosze - o.saldoGrosze;
  if (reszta <= 0) return [];
  if (o.saldoGrosze > 0) return [{ rodzaj: "DOPLATA", kwotaGrosze: reszta, opis: "Dopłata pozostałej kwoty" }];
  const opcje: OpcjaPlatnosci[] = [{ rodzaj: "CALOSC", kwotaGrosze: reszta, opis: "Całość" }];
  if (o.zaliczkaGrosze != null && o.zaliczkaGrosze > 0 && o.zaliczkaGrosze < reszta) {
    opcje.unshift({ rodzaj: "ZALICZKA", kwotaGrosze: o.zaliczkaGrosze, opis: "Zaliczka" });
  }
  return opcje;
}

/**
 * Twarda blokada sekcji 11: bez zatwierdzonej konfiguracji nie ma płatności. Do tego: operator płatności dostępny
 * (tylko atrapa w trybie testowym) i znana cena zestawu.
 */
export function bladPlatnosci(o: { konfiguracjaStatus: string; operatorDostepny: boolean; kwotaBruttoGrosze: number | null }): string | null {
  if (!mozeOplacic(o.konfiguracjaStatus)) return "Płatność możliwa dopiero po zatwierdzeniu konfiguracji przez instalatora.";
  if (!o.operatorDostepny) return "Płatności niedostępne: operator płatności do ustalenia (działa tylko tryb testowy).";
  if (o.kwotaBruttoGrosze == null) return "Cena zestawu do weryfikacji – wycena po kontakcie, płatność niedostępna.";
  return null;
}

// ───────── Odstąpienie od umowy (konsument, 14 dni) ─────────

export const DNI_ODSTAPIENIA = 14;

/**
 * Koniec terminu odstąpienia: 14 dni od dnia objęcia towaru w posiadanie. Dnia dostawy nie liczymy (art. 111 § 2 KC),
 * termin upływa z końcem 14. dnia w czasie polskim (Europe/Warsaw). null = towar jeszcze niedostarczony.
 * Przesunięcie, gdy ostatni dzień wypada w dzień wolny – do weryfikacji przez prawnika (nie stosujemy).
 */
export function terminOdstapienia(dostarczono: Date | null): Date | null {
  if (!dostarczono) return null;
  return koniecDniaWarszawa(dodajDni(dzienWarszawa(dostarczono), DNI_ODSTAPIENIA));
}

/**
 * Data dostawy wpisana przez nadzór przy statusie „dostarczone” („RRRR-MM-DD”, kalendarz Europe/Warsaw).
 * Puste = dziś. Nie później niż dziś (data z przyszłości przesunęłaby termin odstąpienia). Zapis: północ tego dnia w Polsce.
 */
export function dataDostawy(tekst: string, teraz = new Date()): { ok: true; data: Date } | { ok: false; blad: string } {
  const dzis = dzienWarszawa(teraz);
  const t = tekst.trim() || dzis;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return { ok: false, blad: "Data dostawy w formacie RRRR-MM-DD." };
  const d = poczatekDniaWarszawa(t);
  if (Number.isNaN(d.getTime()) || dzienWarszawa(d) !== t) return { ok: false, blad: "Nieprawidłowa data dostawy." };
  if (t > dzis) return { ok: false, blad: "Data dostawy nie może być późniejsza niż dziś." };
  return { ok: true, data: d };
}

const MOZNA_ODSTAPIC: StatusZamowieniaKlienta[] = ["ZALICZKA_OPLACONA", "OPLACONE", "ZAMOWIONE", "WYSLANE", "DOSTARCZONE"];

/** Konsument może odstąpić także przed dostawą; po dostawie – do końca terminu. */
export function mozeOdstapic(o: { konsument: boolean; status: StatusZamowieniaKlienta; dostarczono: Date | null }, teraz = new Date()): Wynik {
  if (!o.konsument) return blad("Prawo odstąpienia od umowy w 14 dni przysługuje konsumentom.");
  if (!MOZNA_ODSTAPIC.includes(o.status)) return blad("Na tym etapie zamówienia odstąpienie nie jest możliwe.");
  const t = terminOdstapienia(o.dostarczono);
  if (t && teraz > t) return blad("Termin odstąpienia od umowy (14 dni od dostawy) upłynął.");
  return { ok: true };
}

// ───────── Dane dostawy ─────────

export const schematDostawy = z.object({
  odbiorca: z.string().trim().min(3, "Podaj imię i nazwisko albo nazwę firmy odbiorcy.").max(120),
  ulica: z.string().trim().min(3, "Podaj ulicę i numer.").max(160),
  kodPocztowy: z.string().trim().regex(/^\d{2}-\d{3}$/, "Kod pocztowy w formacie 00-000."),
  miejscowosc: z.string().trim().min(2, "Podaj miejscowość.").max(80),
  telefon: z.string().trim().transform((t) => t.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "")).pipe(z.string().regex(/^\d{9}$/, "Telefon: 9 cyfr.")),
  konsument: z.enum(["tak", "nie"], { message: "Wskaż, czy kupujesz jako konsument." }).transform((v) => v === "tak"),
  regulamin: z.literal("tak", { message: "Zaakceptuj regulamin sprzedaży." }),
});
export type DaneDostawy = z.infer<typeof schematDostawy>;

// ───────── Pozycje i kwota ─────────

/** Cena jednostkowa pozycji z cennika (cenaProduktu) – null = do weryfikacji. */
export interface CenaPozycji {
  brutto: number | null;
  netto: number | null;
  zakupNetto: number | null;
  vatProc: number | null;
  zrodlo: string | null;
  demo: boolean;
}

export interface PozycjaBomSprzedazy { nazwa: string; ilosc: number; jednostka: string; rodzaj: string; slug?: string; cena?: number | null; demo?: boolean }

export interface NowaPozycjaKlienta {
  produktId: string | null; slug: string | null; nazwa: string; ilosc: number; jednostka: string;
  cenaBrutto: number | null; cenaNetto: number | null; vatProc: number | null; cenaZakupuNetto: number | null; zrodloCeny: string; demo: boolean;
}

/**
 * BOM → pozycje sprzedaży: tylko towar (prace montażowe rozlicza instalator). Cena z cennika Piecomatu (sekcja 6);
 * bez ceny → pozycja „do weryfikacji” i zamówienie niemożliwe. Cena z katalogu pokazowego tylko w trybie demo.
 */
export function pozycjeSprzedazy(bom: PozycjaBomSprzedazy[], ceny: Map<string, { produktId: string; cena: CenaPozycji }>, trybDemo: boolean): { pozycje: NowaPozycjaKlienta[]; braki: string[] } {
  const pozycje: NowaPozycjaKlienta[] = [];
  const braki: string[] = [];
  for (const b of bom) {
    if (b.rodzaj === "montaz") continue;
    const c = b.slug ? ceny.get(b.slug) : undefined;
    if (c && c.cena.brutto != null) {
      pozycje.push({ produktId: c.produktId, slug: b.slug!, nazwa: b.nazwa, ilosc: b.ilosc, jednostka: b.jednostka, cenaBrutto: c.cena.brutto, cenaNetto: c.cena.netto, vatProc: c.cena.vatProc, cenaZakupuNetto: c.cena.zakupNetto, zrodloCeny: c.cena.zrodlo ?? "cennik", demo: c.cena.demo });
      continue;
    }
    if (!c && trybDemo && b.demo && b.cena != null) {
      pozycje.push({ produktId: null, slug: b.slug ?? null, nazwa: b.nazwa, ilosc: b.ilosc, jednostka: b.jednostka, cenaBrutto: b.cena, cenaNetto: null, vatProc: null, cenaZakupuNetto: null, zrodloCeny: "demo (katalog pokazowy)", demo: true });
      continue;
    }
    braki.push(b.nazwa);
    pozycje.push({ produktId: c?.produktId ?? null, slug: b.slug ?? null, nazwa: b.nazwa, ilosc: b.ilosc, jednostka: b.jednostka, cenaBrutto: null, cenaNetto: null, vatProc: null, cenaZakupuNetto: c?.cena.zakupNetto ?? null, zrodloCeny: "do weryfikacji", demo: false });
  }
  return { pozycje, braki };
}

const D = (v: number | string | Dec) => new Decimal(v);
const doGroszy = (zl: Dec) => zl.times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

/** Σ ilość × cena brutto – dokładnie, zaokrąglone raz do grosza (ROUND_HALF_UP). null, gdy którakolwiek pozycja bez ceny. */
export function sumaBruttoGrosze(p: { ilosc: number | Dec; cenaBrutto: number | Dec | null }[]): number | null {
  if (!p.length || p.some((x) => x.cenaBrutto == null)) return null;
  return doGroszy(p.reduce((s, x) => s.plus(D(x.ilosc).times(D(x.cenaBrutto!))), D(0)));
}

/** Format numeru zamówienia klienta. */
export const numerZamowieniaKlienta = (rok: number, n: bigint | number) => `ZK-${rok}-${String(n).padStart(5, "0")}`;

/** Wpis historii zamówienia (kto, kiedy, co). */
export interface WpisHistorii { status: StatusZamowieniaKlienta; kto: string; kiedy: string; uwaga?: string }
export const wpisHistorii = (status: StatusZamowieniaKlienta, kto: string, uwaga?: string, teraz = new Date()): WpisHistorii => ({ status, kto, kiedy: teraz.toISOString(), ...(uwaga ? { uwaga: uwaga.slice(0, 300) } : {}) });

/** Cena w złotych (Decimal / liczba z 2 miejscami) → grosze, dokładnie (ROUND_HALF_UP). */
export const zlNaGrosze = (v: number | string | Dec) => doGroszy(D(v));
