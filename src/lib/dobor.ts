/**
 * Silnik doboru C.O. + C.W.U. (sekcja 7). Czyste funkcje: wszystkie współczynniki przychodzą z zewnątrz
 * (WspolczynnikiDoboru – zatwierdzone przez nadzór w tabeli Konfiguracja, src/lib/silnik/wspolczynniki.ts).
 * Brak współczynnika = brak liczby (null) i „do weryfikacji” – nigdy wartość z pamięci.
 * To dobór, nie projekt instalacji: wynik zawsze weryfikuje instalator.
 */
import { przedzialyRokuBudowy, type PrzedzialRoku } from "@/lib/konfiguracja";
import type { Ocieplenie, Paliwo, WspolczynnikiDoboru } from "@/lib/silnik/wspolczynniki";

export type { Ocieplenie, Paliwo } from "@/lib/silnik/wspolczynniki";
export type Ogrzewanie = "grzejniki" | "podlogowka" | "mieszane" | "nie_wiem";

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

export interface WynikCwu {
  status: "do_weryfikacji" | "policzone";
  /** Dobowe zużycie C.W.U. [l]. */
  zuzycieDobowe: number | null;
  zasobnikL: number | null;
  /** Dodatkowa moc na C.W.U. [kW]. */
  mocKw: number | null;
}

export interface WynikDoboru {
  mocWskaznikowaKw: number | null;
  /** Przedział metody wskaźnikowej dla metrażu i roku budowy [kW] (dolna–górna granica W/m²). */
  zakresWskaznikowyKw: [number, number] | null;
  mocZuzyciaKw: number | null;
  /** Moc na C.O. (średnia metod albo metoda wskaźnikowa). */
  mocCoKw: number | null;
  /** Moc łączna C.O. + C.W.U. – podstawa doboru urządzenia. null = do weryfikacji (brak zestawu automatycznego). */
  mocKw: number | null;
  rozbieznosc: number | null;
  doWeryfikacji: boolean;
  powodyWeryfikacji: string[];
  temperaturaZasilania: "W35" | "W55" | "do_weryfikacji";
  cwu: WynikCwu;
  zalozenia: string[];
  sugestie: string[];
  /** Użyto co najmniej jednej wartości pokazowej (oznaczenie „demo”). */
  demo: boolean;
}

const zaokr = (x: number) => Math.round(x * 10) / 10;
const etykietaRoku = (k: PrzedzialRoku) => przedzialyRokuBudowy.find((p) => p.klucz === k)!.etykieta;

/** Przedział mocy metody wskaźnikowej [kW] dla metrażu i roku budowy albo null (brak wskaźników). */
export function zakresWskaznikowy(w: WspolczynnikiDoboru, metraz: number, rok: PrzedzialRoku): [number, number] | null {
  const wm2 = w.wskaznikiWm2[rok];
  return wm2 ? [(metraz * wm2[0]) / 1000, (metraz * wm2[1]) / 1000] : null;
}

/** Metoda wskaźnikowa: W/m² z przedziału roku budowy, położenie w przedziale wg ocieplenia. null = do weryfikacji. */
export function mocWskaznikowa(w: WspolczynnikiDoboru, metraz: number, rok: PrzedzialRoku, ocieplenie: Ocieplenie): number | null {
  const zakres = zakresWskaznikowy(w, metraz, rok);
  const pozycja = w.pozycjaOcieplenia[ocieplenie];
  if (!zakres || pozycja == null) return null;
  return zakres[0] + (zakres[1] - zakres[0]) * pozycja;
}

/** Metoda zużycia: zużycie × wartość opałowa × sprawność / równoważne godziny. null = do weryfikacji. */
export function mocZuzycia(w: WspolczynnikiDoboru, paliwo: Paliwo, zuzycie: number): number | null {
  const godziny = w.rownowazneGodziny;
  const p = w.paliwa[paliwo];
  if (!godziny || zuzycie <= 0 || p.kWhNaJednostke == null || p.sprawnoscStara == null) return null;
  return (zuzycie * p.kWhNaJednostke * p.sprawnoscStara) / godziny;
}

/** C.W.U.: zużycie na osobę → pojemność zasobnika i dodatkowa moc. Każdy brak współczynnika → null. */
export function policzCwu(w: WspolczynnikiDoboru, osoby: number | null): WynikCwu {
  const c = w.cwu;
  if (!osoby || osoby <= 0) return { status: "do_weryfikacji", zuzycieDobowe: null, zasobnikL: null, mocKw: null };
  const zuzycieDobowe = c.litryNaOsobe == null ? null : c.litryNaOsobe * osoby;
  let zasobnikL: number | null = null;
  if (zuzycieDobowe != null && c.mnoznikZasobnika != null) {
    const surowa = zuzycieDobowe * c.mnoznikZasobnika;
    zasobnikL = c.krokZasobnikaL ? Math.ceil(surowa / c.krokZasobnikaL) * c.krokZasobnikaL : Math.ceil(surowa);
  }
  const mocKw = c.mocNaOsobeKw == null ? null : zaokr(c.mocNaOsobeKw * osoby);
  return { status: zasobnikL != null ? "policzone" : "do_weryfikacji", zuzycieDobowe, zasobnikL, mocKw };
}

export function dobierz(dane: DaneDomu, w: WspolczynnikiDoboru): WynikDoboru {
  const zalozenia: string[] = [];
  const powody: string[] = [];
  const sugestie: string[] = [];

  let metraz = dane.metraz && dane.metraz > 0 ? dane.metraz : null;
  if (metraz == null) {
    metraz = w.domyslne.metraz;
    if (metraz != null) zalozenia.push(`Metraż przyjęty jako ${metraz} m² (wartość uśredniona).`);
    else powody.push("Nie znamy metrażu, a wartość uśredniona nie jest jeszcze zatwierdzona – moc do weryfikacji.");
  } else {
    const { min, max } = w.zakresMetrazu;
    if ((min != null && metraz < min) || (max != null && metraz > max)) {
      powody.push(`Metraż ${metraz} m² jest poza zakresem automatycznego doboru – zalecamy oględziny.`);
    }
  }

  let rok: PrzedzialRoku | null = dane.rokBudowy === "nie_wiem" ? w.domyslne.rok : dane.rokBudowy;
  if (dane.rokBudowy === "nie_wiem") {
    if (rok) zalozenia.push(`Rok budowy przyjęty jako ${etykietaRoku(rok)} (wartość uśredniona).`);
    else powody.push("Nie znamy roku budowy, a wartość uśredniona nie jest jeszcze zatwierdzona – moc do weryfikacji.");
  }
  if (dane.ocieplenie === "nie_wiem") zalozenia.push("Ocieplenie nieznane – przyjęta wartość uśredniona z panelu nadzoru.");

  const zakres = metraz != null && rok ? zakresWskaznikowy(w, metraz, rok) : null;
  if (metraz != null && rok && !zakres) powody.push(`Brak zatwierdzonych wskaźników W/m² dla budynków z okresu ${etykietaRoku(rok)} – moc do weryfikacji.`);
  const wsk = metraz != null && rok ? mocWskaznikowa(w, metraz, rok, dane.ocieplenie) : null;
  if (zakres && wsk == null) powody.push("Brak zatwierdzonej poprawki na ocieplenie – podajemy tylko przedział, moc do weryfikacji.");

  let zuz: number | null = null;
  if (dane.paliwo !== "nie_wiem" && dane.zuzycie) {
    zuz = mocZuzycia(w, dane.paliwo, dane.zuzycie);
    if (zuz == null) zalozenia.push("Metoda zużycia pominięta – brak zatwierdzonych współczynników (wartość opałowa, sprawność, godziny pracy).");
  } else {
    zalozenia.push("Bez danych o zużyciu paliwa – wynik tylko z metody wskaźnikowej.");
  }

  let rozbieznosc: number | null = null;
  let mocCo: number | null = wsk;
  if (zuz != null && wsk != null) {
    rozbieznosc = Math.abs(wsk - zuz) / Math.max(wsk, zuz);
    mocCo = (wsk + zuz) / 2;
    if (w.progRozbieznosci == null) {
      powody.push("Brak zatwierdzonego progu rozbieżności metod – wynik do weryfikacji.");
    } else if (rozbieznosc > w.progRozbieznosci) {
      powody.push(`Metody różnią się o ${Math.round(rozbieznosc * 100)}% – zalecamy oględziny zamiast automatycznego zestawu.`);
    }
  } else if (zuz != null && wsk == null) {
    mocCo = zuz;
    zalozenia.push("Moc tylko z metody zużycia (metoda wskaźnikowa do weryfikacji).");
  }

  const osoby = dane.osoby ?? w.domyslne.osoby;
  if (!dane.osoby && osoby) zalozenia.push(`Liczba osób przyjęta jako ${osoby} (wartość uśredniona).`);
  const cwu = policzCwu(w, osoby);
  if (cwu.zasobnikL == null) zalozenia.push("Pojemność zasobnika C.W.U. – do weryfikacji (brak zatwierdzonego zużycia na osobę albo liczby osób).");
  if (cwu.mocKw == null) zalozenia.push("Dodatkowa moc na C.W.U. – do weryfikacji (brak zatwierdzonego współczynnika); moc obejmuje tylko C.O.");

  const mocKw = mocCo == null ? null : zaokr(mocCo + (cwu.mocKw ?? 0));

  const temperaturaZasilania = dane.ogrzewanie === "podlogowka" ? "W35" : dane.ogrzewanie === "nie_wiem" ? "do_weryfikacji" : "W55";
  if (dane.ogrzewanie === "grzejniki" || dane.ogrzewanie === "mieszane") {
    sugestie.push("Przy pompie ciepła instalator oceni, czy wymienić część grzejników na większe (niższa temperatura zasilania = lepsza sprawność).");
  }

  const zrodla = Object.values(w.zrodla);
  return {
    mocWskaznikowaKw: wsk == null ? null : zaokr(wsk),
    zakresWskaznikowyKw: zakres ? [zaokr(zakres[0]), zaokr(zakres[1])] : null,
    mocZuzyciaKw: zuz == null ? null : zaokr(zuz),
    mocCoKw: mocCo == null ? null : zaokr(mocCo),
    mocKw,
    rozbieznosc,
    doWeryfikacji: powody.length > 0 || mocKw == null,
    powodyWeryfikacji: powody,
    temperaturaZasilania,
    cwu,
    zalozenia,
    sugestie,
    demo: zrodla.includes("demo"),
  };
}
