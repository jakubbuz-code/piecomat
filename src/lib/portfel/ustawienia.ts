/**
 * Ustawienia portfela instalatora i fakturowania (15i), zapisywane w tabeli Konfiguracja.
 * Zasada nadrzędna: żadnych kwot ani stawek z pamięci. Brak ceny zapytania = rozliczenia wyłączone („do ustalenia”),
 * brak stawki VAT = fakturowanie wyłączone. Kwoty w groszach (liczby całkowite), nigdy float.
 */

export const KLUCZ_PORTFELA = "portfel.ustawienia";
export const KLUCZ_FAKTUR = "faktury.ustawienia";
export const DO_USTALENIA = "do ustalenia";

export interface UstawieniaPortfela {
  /** Przełącznik modułu (sekcja 15: każdy moduł ma przełącznik w panelu nadzoru). */
  wlaczony: boolean;
  /**
   * Cena za umówione spotkanie (decyzja Kuby 19.12.2026: instalator płaci za spotkanie umówione z klientem, nie za przyjęte
   * zapytanie). Nazwa pola historyczna – zostawiona, by nie migrować danych. null = cena do ustalenia w umowie.
   */
  cenaZapytaniaGrosze: number | null;
  /** true = saldo nie może spaść poniżej zera (przyjęcie płatnego zapytania wymaga środków). */
  blokadaUjemnegoSalda: boolean;
  /** Próg niskiego salda (ostrzeżenie w panelu); null = bez ostrzeżenia. */
  progNiskiegoSaldaGrosze: number | null;
}

export interface DaneSprzedawcy {
  nazwa: string;
  nip: string;
  adres: string;
  rachunek: string;
}

export interface UstawieniaFaktur {
  /** Stawka VAT w procentach; null = do ustalenia (fakturowanie wyłączone). */
  stawkaVatProc: number | null;
  sprzedawca: DaneSprzedawcy;
}

export const domyslnePortfela: UstawieniaPortfela = { wlaczony: false, cenaZapytaniaGrosze: null, blokadaUjemnegoSalda: true, progNiskiegoSaldaGrosze: null };
export const domyslneFaktur: UstawieniaFaktur = { stawkaVatProc: null, sprzedawca: { nazwa: "", nip: "", adres: "", rachunek: "" } };

const liczbaCalkowita = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) ? v : null);

export function scalPortfel(z: unknown): UstawieniaPortfela {
  const o = (z && typeof z === "object" ? z : {}) as Record<string, unknown>;
  return {
    wlaczony: o.wlaczony === true,
    cenaZapytaniaGrosze: liczbaCalkowita(o.cenaZapytaniaGrosze),
    blokadaUjemnegoSalda: o.blokadaUjemnegoSalda !== false,
    progNiskiegoSaldaGrosze: liczbaCalkowita(o.progNiskiegoSaldaGrosze),
  };
}

export function scalFaktury(z: unknown): UstawieniaFaktur {
  const o = (z && typeof z === "object" ? z : {}) as Record<string, unknown>;
  const s = (o.sprzedawca && typeof o.sprzedawca === "object" ? o.sprzedawca : {}) as Record<string, unknown>;
  const t = (v: unknown) => (typeof v === "string" ? v : "");
  return { stawkaVatProc: liczbaCalkowita(o.stawkaVatProc), sprzedawca: { nazwa: t(s.nazwa), nip: t(s.nip), adres: t(s.adres), rachunek: t(s.rachunek) } };
}

/** Cena za umówione spotkanie dla firmy: cena firmy nadpisuje cenę ogólną. null = rozliczenia wyłączone albo cena do ustalenia. */
export function cenaZapytania(u: UstawieniaPortfela, cenaFirmyGrosze: number | null | undefined): number | null {
  if (!u.wlaczony) return null;
  return cenaFirmyGrosze ?? u.cenaZapytaniaGrosze;
}

export const CENA_DO_USTALENIA = "Cena za umówione spotkanie do ustalenia w umowie – skontaktuj się z Piecomatem.";

/**
 * Rozliczenia włączone, ale ani firma, ani ustawienia ogólne nie mają ceny za umówione spotkanie (kwota nieznana –
 * ustalana w umowie). Wtedy przyjęcie zapytania i oznaczenie spotkania są blokowane, zamiast działać za darmo.
 */
export function cenaDoUstalenia(u: UstawieniaPortfela, cenaFirmyGrosze: number | null | undefined): boolean {
  return u.wlaczony && cenaZapytania(u, cenaFirmyGrosze) == null;
}

/** Czy firma może dostać kolejne płatne zapytanie (15i: brak środków → zapytanie trafia do kolejnej firmy). */
export function stacNaZapytanie(u: UstawieniaPortfela, cenaFirmyGrosze: number | null | undefined, saldoGrosze: bigint | number): boolean {
  const cena = cenaZapytania(u, cenaFirmyGrosze);
  if (cena == null || !u.blokadaUjemnegoSalda) return true;
  return BigInt(saldoGrosze) - BigInt(cena) >= 0n;
}

export function niskieSaldo(u: UstawieniaPortfela, saldoGrosze: bigint | number): boolean {
  return u.progNiskiegoSaldaGrosze != null && BigInt(saldoGrosze) < BigInt(u.progNiskiegoSaldaGrosze);
}

/** Maksymalna kwota pojedynczej operacji – granica techniczna typu Int w bazie, nie limit biznesowy. */
export const MAKS_GROSZE = 2_000_000_000;

/**
 * Kwota wpisana w formularzu („123,45”, „123.45”, „1 234”) → grosze. Zwraca null dla pustego pola,
 * NaN dla błędnego. Parsowanie tekstowe, bez arytmetyki zmiennoprzecinkowej.
 */
export function naGrosze(tekst: string | null | undefined, { ujemne = false } = {}): number | null {
  const s = String(tekst ?? "").replace(/[\s  ]/g, "").replace(/zł$/i, "").replace(",", ".");
  if (s === "") return null;
  const m = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m || (m[1] === "-" && !ujemne)) return NaN;
  const grosze = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(grosze) || grosze > MAKS_GROSZE) return NaN;
  return m[1] === "-" ? -grosze : grosze;
}

const zl = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Grosze → „1 234,56 zł”. Formatowanie z zapisu dziesiętnego (bez dzielenia float), też dla BigInt. null = „do ustalenia”. */
export function zlote(grosze: number | bigint | null | undefined, gdyBrak = DO_USTALENIA): string {
  if (grosze == null) return gdyBrak;
  const g = BigInt(grosze), a = g < 0n ? -g : g;
  const dziesietnie = `${g < 0n ? "-" : ""}${a / 100n}.${String(a % 100n).padStart(2, "0")}`;
  return zl.format(dziesietnie as unknown as number); // Intl.NumberFormat przyjmuje dokładny zapis dziesiętny jako tekst
}

/** Grosze → wartość do pola formularza („123,45”). */
export const doPola = (grosze: number | null | undefined) => (grosze == null ? "" : `${grosze < 0 ? "-" : ""}${Math.floor(Math.abs(grosze) / 100)},${String(Math.abs(grosze) % 100).padStart(2, "0")}`);

export function sprawdzPortfel(u: UstawieniaPortfela): string | null {
  if (u.cenaZapytaniaGrosze != null && (!Number.isSafeInteger(u.cenaZapytaniaGrosze) || u.cenaZapytaniaGrosze <= 0)) return "Cena za umówione spotkanie musi być kwotą większą od zera albo pusta (do ustalenia w umowie).";
  if (u.progNiskiegoSaldaGrosze != null && (!Number.isSafeInteger(u.progNiskiegoSaldaGrosze) || u.progNiskiegoSaldaGrosze < 0)) return "Próg niskiego salda musi być kwotą nieujemną albo pusty.";
  return null;
}

export function sprawdzFaktury(u: UstawieniaFaktur): string | null {
  if (u.stawkaVatProc != null && (!Number.isInteger(u.stawkaVatProc) || u.stawkaVatProc < 0 || u.stawkaVatProc > 100)) return "Stawka VAT musi być liczbą całkowitą od 0 do 100 albo pusta (do ustalenia).";
  if (u.sprzedawca.nip && !poprawnyNip(u.sprzedawca.nip)) return "NIP sprzedawcy jest niepoprawny.";
  return null;
}

/** Suma kontrolna NIP (10 cyfr, wagi ustawowe). */
export function poprawnyNip(nip: string): boolean {
  const c = nip.replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(c)) return false;
  const wagi = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const suma = wagi.reduce((a, w, i) => a + w * Number(c[i]), 0);
  return suma % 11 !== 10 && suma % 11 === Number(c[9]);
}

/** Brakujące dane sprzedawcy potrzebne do wysyłki faktury. */
export function brakiSprzedawcy(s: DaneSprzedawcy): string[] {
  const b: string[] = [];
  if (!s.nazwa.trim()) b.push("nazwa");
  if (!poprawnyNip(s.nip)) b.push("NIP");
  if (!s.adres.trim()) b.push("adres");
  return b;
}
