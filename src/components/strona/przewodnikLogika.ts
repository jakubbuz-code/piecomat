/**
 * Logika przewodnika (strona główna A2) – czyste funkcje, bez Reacta i bazy.
 * Wspólna dla przewodnika (przeglądarka), karty domu PDF (serwer) i kalkulatora mocy.
 * Żadnych współczynników tutaj: moc liczy silnik doboru (src/lib/dobor.ts) ze współczynników z bazy.
 */
import { dobierz, zakresWskaznikowy, type DaneDomu, type Ocieplenie, type Ogrzewanie, type Paliwo, type WynikDoboru } from "@/lib/dobor";
import type { WspolczynnikiDoboru } from "@/lib/silnik/wspolczynniki";
import { przedzialyRokuBudowy, type PrzedzialRoku } from "@/lib/konfiguracja";

/** Produkt w formie potrzebnej przewodnikowi (bez danych prywatnych, tylko to, co i tak jest publiczne). */
export interface ProduktPrzewodnika {
  slug: string;
  nazwa: string;
  kategoria: string;
  kategoriaNazwa: string;
  mocKw: number | null;
  zakresMocy: [number, number] | null;
  cenaOd: number | null;
  listaZum: "tak" | "nie" | "nieznane";
  sprawnosc: number | null;
  demo: boolean;
}

export type Priorytet = "rachunki" | "zakup" | "wygoda" | "dotacja";
export type Teraz = Paliwo | "brak";

export interface Odpowiedzi {
  teraz?: Teraz;
  metraz: number;
  rok?: PrzedzialRoku | "nie_wiem";
  ocieplenie?: Ocieplenie;
  priorytet?: Priorytet;
  /** Kod pocztowy; "" = klient pominął pytanie. undefined = jeszcze nie pytaliśmy. */
  kod?: string;
  /** Liczba domowników (C.W.U.) – z „Dopracuj suwakami”. */
  osoby?: number;
  ogrzewanie?: Ogrzewanie;
}

export const PRIORYTETY: Priorytet[] = ["rachunki", "zakup", "wygoda", "dotacja"];
export const ETYKIETY_PRIORYTETU: Record<Priorytet, string> = { rachunki: "Niskie rachunki", zakup: "Niski koszt zakupu", wygoda: "Wygoda", dotacja: "Dotacja" };
const TERAZ: Teraz[] = ["wegiel", "pellet", "drewno", "gaz", "olej", "prad", "brak"];
const OCIEPLENIA: Ocieplenie[] = ["brak", "czesciowe", "pelne", "nie_wiem"];
const OGRZEWANIA: Ogrzewanie[] = ["grzejniki", "podlogowka", "mieszane", "nie_wiem"];

export const KOD_POCZTOWY = /^\d{2}-\d{3}$/;

/** Normalizacja wpisywanego kodu: same cyfry → 00-000 (myślnik dopisujemy sami). */
export function formatujKod(wpis: string): string {
  const c = wpis.replace(/\D/g, "").slice(0, 5);
  return c.length > 2 ? `${c.slice(0, 2)}-${c.slice(2)}` : c;
}

/** Kategorie bez paliwa stałego – „wygoda”. */
const BEZ_OPALU = new Set(["pompa-ciepla-powietrze-woda", "pompa-ciepla-gruntowa", "kociol-gazowy"]);

/** Czy moc domu mieści się w zakresie mocy urządzenia (z karty producenta). Bez zakresu – moc nominalna nie mniejsza niż potrzebna. */
export function pasuje(p: ProduktPrzewodnika, mocKw: number): boolean {
  if (p.zakresMocy) return mocKw >= p.zakresMocy[0] && mocKw <= p.zakresMocy[1];
  return p.mocKw != null && p.mocKw >= mocKw;
}

/** Kolejność propozycji wg priorytetu. Bez wymyślonych wag: tylko sortowanie po danych z karty i ofert. */
export function propozycje(lista: ProduktPrzewodnika[], mocKw: number, priorytet: Priorytet | undefined): ProduktPrzewodnika[] {
  const pas = lista.filter((p) => pasuje(p, mocKw));
  const cena = (p: ProduktPrzewodnika) => p.cenaOd ?? Number.POSITIVE_INFINITY;
  const sorty: Record<Priorytet, (a: ProduktPrzewodnika, b: ProduktPrzewodnika) => number> = {
    rachunki: (a, b) => Number(b.kategoria.startsWith("pompa")) - Number(a.kategoria.startsWith("pompa")) || (b.sprawnosc ?? 0) - (a.sprawnosc ?? 0) || cena(a) - cena(b),
    zakup: (a, b) => cena(a) - cena(b),
    wygoda: (a, b) => Number(BEZ_OPALU.has(b.kategoria)) - Number(BEZ_OPALU.has(a.kategoria)) || cena(a) - cena(b),
    dotacja: (a, b) => Number(b.listaZum === "tak") - Number(a.listaZum === "tak") || cena(a) - cena(b),
  };
  const posortowane = [...pas].sort(sorty[priorytet ?? "rachunki"]);
  // Po jednym modelu z kategorii, żeby trzy propozycje były naprawdę różne.
  const wynik: ProduktPrzewodnika[] = [];
  for (const p of posortowane) if (!wynik.some((x) => x.kategoria === p.kategoria)) wynik.push(p);
  for (const p of posortowane) if (wynik.length < 3 && !wynik.includes(p)) wynik.push(p);
  return wynik.slice(0, 3);
}

/** Dane domu dla silnika doboru z odpowiedzi przewodnika. */
export function daneDomuZOdpowiedzi(o: Odpowiedzi): DaneDomu {
  return {
    kodPocztowy: o.kod ?? "",
    metraz: o.metraz,
    rokBudowy: o.rok ?? "nie_wiem",
    ocieplenie: o.ocieplenie ?? "nie_wiem",
    paliwo: o.teraz && o.teraz !== "brak" ? o.teraz : "nie_wiem",
    zuzycie: null,
    ogrzewanie: o.ogrzewanie ?? "nie_wiem",
    osoby: o.osoby ?? null,
  };
}

export interface ZakresMocy {
  /** Dolna i górna granica [kW] – zaokrąglone na zewnątrz do pełnych kW (bez fałszywej precyzji). */
  od: number;
  do: number;
  /** Szacunek środkowy z silnika (C.O. + C.W.U.) – dopiero gdy znamy ocieplenie; null = jeszcze nie / do weryfikacji. */
  srodek: number | null;
}

/**
 * Zakres mocy do pokazania klientowi. Przedział metody wskaźnikowej (W/m² dla roku budowy z bazy) + moc C.W.U. (jeśli
 * współczynnik zatwierdzony). Gdy rok nieznany – używamy wartości domyślnej z bazy (tak jak silnik). Brak danych = null.
 */
export function zakresMocy(w: WspolczynnikiDoboru, o: Odpowiedzi, wynik: WynikDoboru | null): ZakresMocy | null {
  const rok = !o.rok || o.rok === "nie_wiem" ? w.domyslne.rok : o.rok;
  if (!rok || !o.metraz) return null;
  const z = zakresWskaznikowy(w, o.metraz, rok);
  if (!z) return null;
  const cwu = wynik?.cwu.mocKw ?? 0;
  return { od: Math.floor(z[0] + cwu), do: Math.max(Math.ceil(z[1] + cwu), Math.floor(z[0] + cwu) + 1), srodek: wynik?.mocKw ?? null };
}

/** Pełny wynik silnika dla odpowiedzi (null, dopóki klient nie odpowie na pytanie o ocieplenie). */
export function wynikPrzewodnika(w: WspolczynnikiDoboru, o: Odpowiedzi): WynikDoboru | null {
  if (!o.ocieplenie || !o.rok) return null;
  return dobierz(daneDomuZOdpowiedzi(o), w);
}

/** Zakres jako tekst: „9–13 kW”. */
export const tekstZakresu = (z: ZakresMocy) => `${z.od}–${z.do} kW`;

/**
 * Parametry adresu z odpowiedzi – te same nazwy co /dobor/wynik, /zapytanie i /api/karta-domu (daneZParametrow).
 * `teraz=brak` (nowy dom) przenosimy osobno, bo silnik nie zna takiego paliwa.
 */
export function parametryZOdpowiedzi(o: Odpowiedzi): URLSearchParams {
  const q = new URLSearchParams();
  q.set("metraz", String(o.metraz));
  if (o.rok) q.set("rok", o.rok);
  if (o.ocieplenie) q.set("ocieplenie", o.ocieplenie);
  if (o.teraz && o.teraz !== "brak") q.set("paliwo", o.teraz);
  if (o.teraz === "brak") q.set("teraz", "brak");
  if (o.priorytet) q.set("priorytet", o.priorytet);
  if (o.kod && KOD_POCZTOWY.test(o.kod)) q.set("kod", o.kod);
  if (o.osoby) q.set("osoby", String(o.osoby));
  if (o.ogrzewanie && o.ogrzewanie !== "nie_wiem") q.set("ogrzewanie", o.ogrzewanie);
  return q;
}

type SP = Record<string, string | string[] | undefined>;
const s = (sp: SP, k: string) => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v) ?? ""; };

/**
 * Odpowiedzi z parametrów adresu (link powrotny z karty domu, powrót z wyniku). Tylko poprawne wartości;
 * null = w adresie nie ma kompletu, żeby pokazać koniec przewodnika.
 */
export function odpowiedziZParametrow(sp: SP): Odpowiedzi | null {
  const metraz = Math.round(Number(s(sp, "metraz")));
  const rok = s(sp, "rok");
  const ocieplenie = s(sp, "ocieplenie") as Ocieplenie;
  if (!Number.isFinite(metraz) || metraz < 10 || metraz > 2000) return null;
  const rokOk = rok === "nie_wiem" || przedzialyRokuBudowy.some((p) => p.klucz === rok);
  if (!rokOk || !OCIEPLENIA.includes(ocieplenie)) return null;
  const paliwo = s(sp, "paliwo");
  const teraz = s(sp, "teraz") === "brak" ? "brak" : (TERAZ.includes(paliwo as Teraz) ? (paliwo as Teraz) : undefined);
  const priorytet = PRIORYTETY.find((p) => p === s(sp, "priorytet"));
  const kod = s(sp, "kod");
  const osoby = Math.round(Number(s(sp, "osoby")));
  const ogrzewanie = OGRZEWANIA.find((x) => x === s(sp, "ogrzewanie"));
  return {
    metraz, rok: rok as PrzedzialRoku | "nie_wiem", ocieplenie, teraz, priorytet,
    // Kod w adresie bez poprawnego formatu = pominięty (pytanie i tak padło).
    kod: KOD_POCZTOWY.test(kod) ? kod : "",
    ...(Number.isFinite(osoby) && osoby >= 1 && osoby <= 20 ? { osoby } : {}),
    ...(ogrzewanie ? { ogrzewanie } : {}),
  };
}

/** Polska odmiana „model / modele / modeli”. */
export function odmianaModeli(n: number): string {
  if (n === 1) return "model";
  const d = n % 10, s100 = n % 100;
  return d >= 2 && d <= 4 && (s100 < 12 || s100 > 14) ? "modele" : "modeli";
}
