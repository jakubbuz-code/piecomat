/**
 * Wybór stawki za pozycję prac (sekcja 9) – czyste funkcje bez bazy, testowalne.
 *
 * Kolejność: instalator-powiat → instalator-województwo → instalator-ogólna → regionalny-powiat →
 * regionalny-województwo → „wycena po kontakcie”.
 *
 * Historia: każda zmiana to nowy wiersz. Dla klucza (pozycja, instalator, województwo, powiat) obowiązuje
 * najnowszy wiersz z obowiazujeOd ≤ teraz (remis rozstrzyga `nr` – kolejność zapisu w bazie). Kwota null w najnowszym wierszu = stawka usunięta
 * (unieważnia starsze wiersze i przechodzimy do następnego poziomu).
 */
import { WYCENA_PO_KONTAKCIE } from "@/lib/format";

export interface WierszStawki {
  id?: string;
  /** Klucz pozycji prac (PozycjaPrac.klucz). */
  pozycja: string;
  /** null = cennik regionalny. */
  instalatorId: string | null;
  /** Nazwa województwa; null = stawka ogólna instalatora. */
  woj: string | null;
  /** Nazwa powiatu; null = całe województwo. */
  powiat: string | null;
  kwota: number | null;
  obowiazujeOd: Date;
  /** Kolejność zapisu (StawkaPrac.nr, sekwencja) – rozstrzyga remis przy tej samej obowiazujeOd. */
  nr?: number;
  demo?: boolean;
  doWyjasnienia?: boolean;
}

export type PoziomCennika =
  | "instalator-powiat"
  | "instalator-wojewodztwo"
  | "instalator-ogolna"
  | "regionalny-powiat"
  | "regionalny-wojewodztwo"
  | "brak";

export interface WynikStawki {
  kwota: number | null;
  /** Opis dla klienta: czyj cennik użyto. */
  czyj: string;
  poziom: PoziomCennika;
  demo: boolean;
  wiersz?: WierszStawki;
}

export const BRAK_CENNIKA = `brak cennika – ${WYCENA_PO_KONTAKCIE}`;

export const normalizuj = (s: string | null | undefined) => (s ?? "").trim().toLocaleLowerCase("pl");

export const kluczStawki = (w: Pick<WierszStawki, "pozycja" | "instalatorId" | "woj" | "powiat">) =>
  [w.pozycja, w.instalatorId ?? "", normalizuj(w.woj), normalizuj(w.powiat)].join("|");

/**
 * Czy wiersz `a` jest nowszy niż `b`: późniejsza obowiazujeOd, a przy remisie większy `nr` (kolejność zapisu).
 * Gdy któryś wiersz nie ma `nr` (dane spoza bazy), przy remisie wygrywa `a` – czyli późniejszy w tablicy.
 */
export function nowszy(a: WierszStawki, b: WierszStawki): boolean {
  const da = a.obowiazujeOd.getTime();
  const dbb = b.obowiazujeOd.getTime();
  if (da !== dbb) return da > dbb;
  if (a.nr != null && b.nr != null) return a.nr > b.nr;
  return true;
}

/** Najnowszy wiersz dla każdego klucza (także z kwotą null – usunięcie). Remis dat rozstrzyga `nr`, niezależnie od kolejności w tablicy. */
export function aktualneStawki(wiersze: WierszStawki[], teraz: Date = new Date()): WierszStawki[] {
  const m = new Map<string, WierszStawki>();
  for (const w of wiersze) {
    if (w.obowiazujeOd.getTime() > teraz.getTime()) continue;
    const k = kluczStawki(w);
    const b = m.get(k);
    if (!b || nowszy(w, b)) m.set(k, w);
  }
  return [...m.values()];
}

export interface ZapytanieOStawke {
  pozycja: string;
  woj: string | null | undefined;
  powiat: string | null | undefined;
  instalatorId?: string | null;
  nazwaInstalatora?: string | null;
  teraz?: Date;
}

export function wybierzStawke(wiersze: WierszStawki[], z: ZapytanieOStawke): WynikStawki {
  const woj = normalizuj(z.woj);
  const powiat = normalizuj(z.powiat);
  const akt = aktualneStawki(wiersze.filter((w) => w.pozycja === z.pozycja), z.teraz);
  const znajdz = (f: (w: WierszStawki) => boolean) => akt.find((w) => w.kwota != null && f(w));
  const wPowiecie = (w: WierszStawki) => !!woj && !!powiat && normalizuj(w.woj) === woj && normalizuj(w.powiat) === powiat;
  const wWoj = (w: WierszStawki) => !!woj && normalizuj(w.woj) === woj && !normalizuj(w.powiat);
  const ogolna = (w: WierszStawki) => !normalizuj(w.woj) && !normalizuj(w.powiat);

  const wynik = (w: WierszStawki, poziom: PoziomCennika, czyj: string): WynikStawki => ({ kwota: w.kwota, czyj, poziom, demo: !!w.demo, wiersz: w });

  if (z.instalatorId) {
    const inst = (w: WierszStawki) => w.instalatorId === z.instalatorId;
    const czyj = `cennik instalatora${z.nazwaInstalatora ? ` ${z.nazwaInstalatora}` : ""}`;
    const a = znajdz((w) => inst(w) && wPowiecie(w));
    if (a) return wynik(a, "instalator-powiat", czyj);
    const b = znajdz((w) => inst(w) && wWoj(w));
    if (b) return wynik(b, "instalator-wojewodztwo", czyj);
    const c = znajdz((w) => inst(w) && ogolna(w));
    if (c) return wynik(c, "instalator-ogolna", czyj);
  }
  const reg = (w: WierszStawki) => w.instalatorId == null;
  const d = znajdz((w) => reg(w) && wPowiecie(w));
  if (d) return wynik(d, "regionalny-powiat", `cennik regionalny (powiat ${d.powiat})`);
  const e = znajdz((w) => reg(w) && wWoj(w));
  if (e) return wynik(e, "regionalny-wojewodztwo", `cennik regionalny (${e.woj})`);
  return { kwota: null, czyj: BRAK_CENNIKA, poziom: "brak", demo: false };
}

/** Odchylenie stawki od regionalnej w %; null, gdy którejś brak albo regionalna ≤ 0. */
export function odchylenieProc(stawka: number | null, regionalna: number | null): number | null {
  if (stawka == null || regionalna == null || regionalna <= 0) return null;
  return ((stawka - regionalna) / regionalna) * 100;
}

/** Próg null = funkcja wyłączona (nic nie jest oznaczane). */
export function przekraczaProg(odchylenie: number | null, prog: number | null): boolean {
  return prog != null && odchylenie != null && Math.abs(odchylenie) > prog;
}

/** Próg odchylenia z Konfiguracja (Json): dodatnia liczba albo null (= nie ustawiono). */
export function progZKonfiguracji(wartosc: unknown): number | null {
  const v = typeof wartosc === "object" && wartosc != null && "proc" in wartosc ? (wartosc as { proc: unknown }).proc : wartosc;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

export type WynikParsowania = { ok: true; kwota: number | null } | { ok: false; blad: string };

/** Górny limit kwoty stawki w formularzu (zł). */
export const KWOTA_MAKS = 1_000_000;

/** Kwota wpisana w formularzu: pusta = brak stawki (null), wpisana musi być > 0 i ≤ 1 000 000 zł. Akceptuje „1 200,50”. */
export function parsujKwote(tekst: string): WynikParsowania {
  const t = tekst.replace(/[\s  ]/g, "").replace(",", ".");
  if (t === "") return { ok: true, kwota: null };
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false, blad: "Kwota: liczba dodatnia, najwyżej 2 miejsca po przecinku." };
  const k = Number(t);
  if (!Number.isFinite(k)) return { ok: false, blad: "Kwota poza zakresem." };
  if (k <= 0) return { ok: false, blad: "Podaj kwotę większą od zera albo zostaw puste" };
  if (k > KWOTA_MAKS) return { ok: false, blad: "Kwota poza zakresem (najwyżej 1 000 000 zł)." };
  return { ok: true, kwota: k };
}

/**
 * Porównuje obecne stawki z wpisanymi w formularzu. Zwraca tylko zmiany (nowe wiersze do zapisu).
 * Wyczyszczenie pola z istniejącą stawką = usunięcie (kwota null).
 */
export function zmianyStawek(
  obecne: Record<string, number | null | undefined>,
  wpisane: Record<string, string>,
): { ok: true; zmiany: { pozycjaId: string; przed: number | null; po: number | null }[] } | { ok: false; blad: string } {
  const zmiany: { pozycjaId: string; przed: number | null; po: number | null }[] = [];
  for (const [pozycjaId, tekst] of Object.entries(wpisane)) {
    const p = parsujKwote(tekst);
    if (!p.ok) return p;
    const przed = obecne[pozycjaId] ?? null;
    if (przed !== p.kwota) zmiany.push({ pozycjaId, przed, po: p.kwota });
  }
  return { ok: true, zmiany };
}
