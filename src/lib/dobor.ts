import { konfiguracja, przedzialyRokuBudowy, type PrzedzialRoku } from "@/lib/konfiguracja";

export type Ocieplenie = "brak" | "czesciowe" | "pelne" | "nie_wiem";
export type Ogrzewanie = "grzejniki" | "podlogowka" | "mieszane" | "nie_wiem";
export type Paliwo = keyof typeof konfiguracja.paliwa.wartosc;

export interface DaneDomu {
  kodPocztowy: string;
  metraz: number | null;
  rokBudowy: PrzedzialRoku | "nie_wiem";
  ocieplenie: Ocieplenie;
  paliwo: Paliwo | "nie_wiem";
  zuzycie: number | null;
  ogrzewanie: Ogrzewanie;
  osoby: number | null;
}

export interface WynikDoboru {
  mocWskaznikowaKw: number;
  mocZuzyciaKw: number | null;
  mocKw: number;
  rozbieznosc: number | null;
  doWeryfikacji: boolean;
  powodyWeryfikacji: string[];
  temperaturaZasilania: "W35" | "W55" | "do_weryfikacji";
  cwu: { zasobnikL: number | null; status: "do_weryfikacji" | "policzone" };
  zalozenia: string[];
}

const zaokr = (x: number) => Math.round(x * 10) / 10;

/** Metoda wskaźnikowa: W/m² z przedziału roku budowy, położenie w przedziale wg ocieplenia. */
export function mocWskaznikowa(metraz: number, rok: PrzedzialRoku | "nie_wiem", ocieplenie: Ocieplenie): number {
  const przedzial = rok === "nie_wiem" ? przedzialyRokuBudowy[2] : przedzialyRokuBudowy.find((p) => p.klucz === rok)!;
  const [min, max] = przedzial.wm2;
  const pozycja = konfiguracja.pozycjaWPrzedziale.wartosc[ocieplenie] ?? 0.5;
  const wm2 = min + (max - min) * pozycja;
  return (metraz * wm2) / 1000;
}

/** Metoda zużycia: zużycie × wartość opałowa × sprawność / równoważne godziny. */
export function mocZuzycia(paliwo: Paliwo, zuzycie: number): number | null {
  const godziny = konfiguracja.rownowazneGodziny.wartosc;
  if (!godziny || zuzycie <= 0) return null;
  const p = konfiguracja.paliwa.wartosc[paliwo];
  const energiaKWh = zuzycie * p.kWhNaJednostke * p.sprawnoscStara;
  return energiaKWh / godziny;
}

export function dobierz(dane: DaneDomu): WynikDoboru {
  const zalozenia: string[] = [];
  const powody: string[] = [];
  let metraz = dane.metraz;
  if (!metraz || metraz <= 0) {
    metraz = konfiguracja.metrazDomyslny.wartosc;
    zalozenia.push(`Metraż przyjęty jako ${metraz} m² (wartość uśredniona).`);
  }
  if (dane.rokBudowy === "nie_wiem") zalozenia.push("Rok budowy przyjęty jako 1996–2008 (wartość uśredniona).");
  if (dane.ocieplenie === "nie_wiem") zalozenia.push("Ocieplenie przyjęte jako częściowe.");

  const wsk = mocWskaznikowa(metraz, dane.rokBudowy, dane.ocieplenie);
  const zuz = dane.paliwo !== "nie_wiem" && dane.zuzycie ? mocZuzycia(dane.paliwo, dane.zuzycie) : null;

  let rozbieznosc: number | null = null;
  let moc = wsk;
  if (zuz != null) {
    rozbieznosc = Math.abs(wsk - zuz) / Math.max(wsk, zuz);
    moc = (wsk + zuz) / 2;
    if (rozbieznosc > konfiguracja.progRozbieznosci.wartosc) {
      powody.push(`Metody różnią się o ${Math.round(rozbieznosc * 100)}% – zalecamy oględziny zamiast automatycznego zestawu.`);
    }
  } else {
    zalozenia.push("Bez danych o zużyciu paliwa – wynik tylko z metody wskaźnikowej.");
  }

  const temperaturaZasilania = dane.ogrzewanie === "podlogowka" ? "W35" : dane.ogrzewanie === "nie_wiem" ? "do_weryfikacji" : "W55";
  const cwuNaOsobe = konfiguracja.cwuNaOsobe.wartosc;
  const cwu = cwuNaOsobe && dane.osoby
    ? { zasobnikL: Math.ceil((cwuNaOsobe * dane.osoby) / 50) * 50, status: "policzone" as const }
    : { zasobnikL: null, status: "do_weryfikacji" as const };
  if (cwu.status === "do_weryfikacji") zalozenia.push("Pojemność zasobnika C.W.U. – do weryfikacji (brak zatwierdzonego zużycia na osobę).");

  return {
    mocWskaznikowaKw: zaokr(wsk),
    mocZuzyciaKw: zuz == null ? null : zaokr(zuz),
    mocKw: zaokr(moc),
    rozbieznosc,
    doWeryfikacji: powody.length > 0,
    powodyWeryfikacji: powody,
    temperaturaZasilania,
    cwu,
    zalozenia,
  };
}
