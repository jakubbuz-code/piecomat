/**
 * „Sprawdź ofertę instalatora” – automatyczna lista kontrolna (czyste funkcje, bez bazy).
 *
 * Nie oceniamy oferty jako „dobra/zła”. Zwracamy listę punktów i pytań do instalatora:
 *  - czy podano moc i jak ją policzono (oraz czy mieści się w przedziale z doboru, jeśli klient go zna),
 *  - czy model jest w naszej bazie i jaki ma status listy ZUM (wiążąca jest wyszukiwarka ZUM),
 *  - czy cena da się zestawić z ceną urządzenia z naszych danych – tylko gdy dane są; inaczej „do weryfikacji”,
 *  - czy zakres obejmuje typowe pozycje (osprzęt według schematu producenta, uruchomienie, demontaż…).
 */
import { normalizuj } from "@/lib/asystent/tekst";
import { ZRODLA } from "@/lib/tresci/zrodla";

export type StatusPunktu = "ok" | "uwaga" | "brak" | "do_weryfikacji" | "info";

export interface PunktListy {
  id: string;
  tytul: string;
  status: StatusPunktu;
  opis: string;
  /** Pytanie, które warto zadać instalatorowi. */
  pytanie?: string;
  link?: { tekst: string; href: string };
  demo?: boolean;
}

export const RODZAJE_URZADZEN = [
  { id: "pompa", nazwa: "Pompa ciepła" },
  { id: "kociol-pellet", nazwa: "Kocioł na pellet" },
  { id: "kociol-drewno", nazwa: "Kocioł na drewno (zgazowujący)" },
  { id: "kociol-gazowy", nazwa: "Kocioł gazowy" },
  { id: "inne", nazwa: "Inne / nie wiem" },
] as const;
export type RodzajUrzadzenia = (typeof RODZAJE_URZADZEN)[number]["id"];

/** Pozycje zakresu, o które pytamy. `dla` – rodzaje urządzeń, których dotyczy pozycja (brak = wszystkie). */
export const POZYCJE_ZAKRESU: { id: string; nazwa: string; pytanie: string; dla?: RodzajUrzadzenia[] }[] = [
  { id: "montaz", nazwa: "Montaż urządzenia", pytanie: "Czy cena obejmuje montaż i co dokładnie się na niego składa?" },
  { id: "osprzet", nazwa: "Osprzęt według schematu producenta (bufor, zasobnik, naczynie, zawory)", pytanie: "Na którym schemacie producenta oparto ofertę i czy są w niej wszystkie elementy, które ten schemat wymaga?" },
  { id: "cwu", nazwa: "Podgrzewanie wody użytkowej (zasobnik)", pytanie: "Czy urządzenie ma grzać wodę użytkową i jaki zasobnik jest w ofercie?" },
  { id: "sterowanie", nazwa: "Sterownik / automatyka pogodowa", pytanie: "Jaki sterownik jest w zestawie i czy obsługuje czujnik pogodowy?" },
  { id: "demontaz", nazwa: "Demontaż i utylizacja starego źródła ciepła", pytanie: "Czy w cenie jest demontaż i utylizacja starego kotła lub pieca?" },
  { id: "elektryka", nazwa: "Prace elektryczne (zasilanie, zabezpieczenia)", pytanie: "Czy w ofercie są prace elektryczne i czy instalacja wymaga zasilania trójfazowego?", dla: ["pompa"] },
  { id: "komin", nazwa: "Komin / wkład kominowy", pytanie: "Czy komin spełnia wymagania producenta kotła i kto to ocenił (np. kominiarz)?", dla: ["kociol-pellet", "kociol-drewno", "kociol-gazowy"] },
  { id: "uruchomienie", nazwa: "Pierwsze uruchomienie przez serwis", pytanie: "Kto wykonuje pierwsze uruchomienie i czy jest ono warunkiem gwarancji producenta?" },
  { id: "gwarancja", nazwa: "Gwarancja i przeglądy", pytanie: "Jaka jest gwarancja, jakie są jej warunki i ile kosztują przeglądy?" },
  { id: "dokumenty", nazwa: "Dokumenty do rozliczenia dotacji", pytanie: "Czy dostanę dokumenty potrzebne do rozliczenia dotacji (faktura z modelem, protokół odbioru)?" },
];

export interface DaneOferty {
  rodzaj: RodzajUrzadzenia;
  /** Model z oferty (np. „Producent Model 8 kW”). */
  model: string;
  /** Moc z oferty (kW) albo null, jeśli oferta jej nie podaje. */
  mocKw: number | null;
  /** Jak instalator policzył moc – z opisu klienta lub treści oferty. */
  opis: string;
  /** Cena brutto z oferty (zł) albo null. */
  cenaBrutto: number | null;
  /** Zaznaczone pozycje zakresu (id z POZYCJE_ZAKRESU). */
  zakres: string[];
  /** Przedział mocy z doboru Piecomatu (kW), jeśli klient go zna. */
  mocZDoboru: [number, number] | null;
}

export interface ProduktKatalogu {
  slug: string;
  producent: string;
  model: string;
  kategoria: string;
  mocKw: number | null;
  zakresMocy: [number, number] | null;
  listaZum: "tak" | "nie" | "nieznane";
  cenaBrutto: number | null;
  zrodloCeny: string | null;
  demo: boolean;
}

const slowaModelu = (s: string) => normalizuj(s).split(/[^a-z0-9]+/).filter((w) => w.length > 0);

/**
 * Dopasowanie modelu z oferty do katalogu: wszystkie słowa nazwy modelu (bez producenta) muszą wystąpić w tekście oferty,
 * a przy kilku kandydatach wygrywa ten z producentem w tekście i dłuższą nazwą. Brak pewnego dopasowania = null.
 */
export function dopasujModel(tekst: string, produkty: ProduktKatalogu[]): ProduktKatalogu | null {
  const slowa = new Set(slowaModelu(tekst));
  if (slowa.size === 0) return null;
  const kandydaci = produkty
    .map((p) => {
      const model = slowaModelu(p.model);
      if (model.length === 0 || !model.every((w) => slowa.has(w))) return null;
      const producent = slowaModelu(p.producent).every((w) => slowa.has(w));
      return { p, punkty: model.join("").length + (producent ? 100 : 0) };
    })
    .filter((x): x is { p: ProduktKatalogu; punkty: number } => x != null)
    .sort((a, b) => b.punkty - a.punkty);
  if (kandydaci.length === 0) return null;
  // Remis bez producenta w tekście = niejednoznaczne → nie zgadujemy.
  if (kandydaci.length > 1 && kandydaci[0].punkty === kandydaci[1].punkty) return null;
  return kandydaci[0].p;
}

const METODY_MOCY: [RegExp, string][] = [
  [/audyt/, "audyt energetyczny"],
  [/ozc|obciazeni\w* ciepln|zapotrzebowani\w* na (cieplo|moc)|12831|oblicze/, "obliczenia zapotrzebowania na ciepło"],
  [/swiadectw\w* (charakterystyki|energetyczn)/, "świadectwo charakterystyki energetycznej"],
  [/zuzyci\w* (paliwa|wegla|gazu|drewna|pelletu)|ile (spalam|palimy)|ton[ay]? (wegla|pelletu)/, "dotychczasowe zużycie paliwa"],
];

const zl = (n: number) => `${new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 }).format(n)} zł`;
const kw = (n: number) => `${new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 }).format(n)} kW`;

export function listaKontrolna(d: DaneOferty, produkty: ProduktKatalogu[]): PunktListy[] {
  const punkty: PunktListy[] = [];
  const opis = normalizuj(`${d.opis} ${d.model}`);

  // 1. Moc i metoda doboru
  if (d.mocKw == null) {
    punkty.push({ id: "moc", tytul: "Moc urządzenia", status: "brak", opis: "Oferta nie podaje mocy – bez niej nie da się porównać ofert ani sprawdzić doboru.", pytanie: "Jaka jest moc urządzenia i jak ją policzono?", link: { tekst: "Sprawdź przedział mocy dla swojego domu", href: "/dobor" } });
  } else {
    const metoda = METODY_MOCY.find(([re]) => re.test(opis))?.[1];
    punkty.push(metoda
      ? { id: "moc", tytul: `Moc: ${kw(d.mocKw)}`, status: "ok", opis: `Podano moc i sposób jej ustalenia (${metoda}).` }
      : { id: "moc", tytul: `Moc: ${kw(d.mocKw)}`, status: "uwaga", opis: "Podano moc, ale nie widać, jak ją policzono.", pytanie: "Z czego wynika ta moc: audyt, obliczenia zapotrzebowania na ciepło, zużycie paliwa czy oszacowanie?" });
    if (d.mocZDoboru) {
      const [min, max] = d.mocZDoboru;
      punkty.push(d.mocKw >= min && d.mocKw <= max
        ? { id: "moc-dobor", tytul: "Moc a dobór Piecomatu", status: "ok", opis: `Moc z oferty mieści się w przedziale z doboru (${kw(min)}–${kw(max)}).` }
        : { id: "moc-dobor", tytul: "Moc a dobór Piecomatu", status: "uwaga", opis: `Moc z oferty jest ${d.mocKw > max ? "wyższa" : "niższa"} niż przedział z doboru (${kw(min)}–${kw(max)}). To nie musi być błąd, ale warto zapytać o powód.`, pytanie: "Dlaczego moc różni się od wyliczonego zapotrzebowania domu?" });
    }
  }

  // 2. Model i lista ZUM
  const produkt = d.model.trim() ? dopasujModel(`${d.model}`, produkty) : null;
  const zum = { tekst: "Wyszukiwarka listy ZUM", href: ZRODLA.listaZum.url };
  if (!d.model.trim()) {
    punkty.push({ id: "model", tytul: "Model urządzenia", status: "brak", opis: "Nie podano modelu. Bez dokładnego modelu nie sprawdzisz listy ZUM, parametrów ani gwarancji.", pytanie: "Jaki dokładnie model (producent i oznaczenie) jest w ofercie?" });
  } else if (!produkt) {
    punkty.push({ id: "model", tytul: "Model urządzenia", status: "do_weryfikacji", opis: "Nie mamy tego modelu w naszej bazie (albo nazwa jest niejednoznaczna). Status listy ZUM i parametry – do weryfikacji.", pytanie: "Poproś o kartę produktu i dokumentację techniczną producenta.", link: zum });
  } else {
    punkty.push({ id: "model", tytul: `Model: ${produkt.producent} ${produkt.model}`, status: "info", opis: "Rozpoznaliśmy model w naszej bazie.", link: { tekst: "Karta modelu w Piecomacie", href: `/produkty/${produkt.slug}` }, demo: produkt.demo });
    if (d.rodzaj !== "kociol-gazowy") {
      punkty.push(
        produkt.listaZum === "tak"
          ? { id: "zum", tytul: "Lista ZUM", status: "ok", opis: "Według naszej bazy model jest na liście ZUM. Do dotacji liczy się status w dniu wystawienia faktury – potwierdź go w wyszukiwarce ZUM.", link: zum, demo: produkt.demo }
          : produkt.listaZum === "nie"
            ? { id: "zum", tytul: "Lista ZUM", status: "uwaga", opis: "Według naszej bazy modelu nie ma na liście ZUM – w programie Czyste Powietrze może to oznaczać brak dotacji na urządzenie.", pytanie: "Czy model jest na liście ZUM? Poproś o identyfikator z wyszukiwarki ZUM.", link: zum, demo: produkt.demo }
            : { id: "zum", tytul: "Lista ZUM", status: "do_weryfikacji", opis: "Nie mamy potwierdzonego statusu listy ZUM dla tego modelu.", pytanie: "Czy model jest na liście ZUM? Poproś o identyfikator z wyszukiwarki ZUM.", link: zum, demo: produkt.demo },
      );
    }
    const mocModelu = produkt.mocKw;
    if (d.mocKw != null && mocModelu != null && Math.abs(mocModelu - d.mocKw) > 0.05 && !(produkt.zakresMocy && d.mocKw >= produkt.zakresMocy[0] && d.mocKw <= produkt.zakresMocy[1])) {
      punkty.push({ id: "moc-model", tytul: "Moc z oferty a moc modelu", status: "uwaga", opis: `W naszej bazie ten model ma moc ${kw(mocModelu)}, a oferta podaje ${kw(d.mocKw)}.`, pytanie: "Dla jakich warunków podano moc w ofercie (temperatura zewnętrzna i zasilania)?", demo: produkt.demo });
    }
  }

  // 3. Cena – tylko gdy mamy cenę urządzenia z naszych danych
  if (d.cenaBrutto == null) {
    punkty.push({ id: "cena", tytul: "Cena", status: "brak", opis: "Oferta nie podaje ceny brutto.", pytanie: "Jaka jest łączna cena brutto i co dokładnie obejmuje?" });
  } else if (!produkt || produkt.cenaBrutto == null) {
    punkty.push({ id: "cena", tytul: `Cena: ${zl(d.cenaBrutto)}`, status: "do_weryfikacji", opis: "Nie mamy ceny tego urządzenia w naszych danych, więc nie porównujemy kwoty. Porównuj oferty o tym samym zakresie." });
  } else if (d.cenaBrutto < produkt.cenaBrutto) {
    punkty.push({ id: "cena", tytul: `Cena: ${zl(d.cenaBrutto)}`, status: "uwaga", opis: `Cena oferty jest niższa niż cena samego urządzenia w naszych danych (${zl(produkt.cenaBrutto)}${produkt.zrodloCeny ? `, źródło: ${produkt.zrodloCeny}` : ""}). Upewnij się, że w ofercie jest właśnie ten model.`, pytanie: "Czy cena dotyczy dokładnie tego modelu i jaki jest zakres oferty?", demo: produkt.demo });
  } else {
    punkty.push({ id: "cena", tytul: `Cena: ${zl(d.cenaBrutto)}`, status: "info", opis: `Cena samego urządzenia w naszych danych: ${zl(produkt.cenaBrutto)}${produkt.zrodloCeny ? ` (źródło: ${produkt.zrodloCeny})` : ""}. Różnicę stanowią osprzęt i prace – oceń ją, porównując zakres, nie samą kwotę. Nie oceniamy, czy cena montażu jest „dobra”.`, demo: produkt.demo });
  }

  // 4. Zakres
  const dotyczy = POZYCJE_ZAKRESU.filter((p) => !p.dla || p.dla.includes(d.rodzaj));
  const brakujace = dotyczy.filter((p) => !d.zakres.includes(p.id));
  punkty.push(brakujace.length === 0
    ? { id: "zakres", tytul: "Zakres oferty", status: "ok", opis: "Zaznaczyłeś wszystkie typowe pozycje. Sprawdź, czy są opisane w ofercie na piśmie." }
    : { id: "zakres", tytul: "Zakres oferty", status: "uwaga", opis: `Nie zaznaczyłeś ${brakujace.length} z ${dotyczy.length} typowych pozycji: ${brakujace.map((p) => p.nazwa.toLowerCase()).join("; ")}. Część może nie być potrzebna w Twoim domu – ale zapytaj.` });
  for (const p of brakujace) punkty.push({ id: `zakres-${p.id}`, tytul: p.nazwa, status: "brak", opis: "Nie widać tej pozycji w ofercie.", pytanie: p.pytanie });

  // 5. Dotacja, zaliczki, kocioł gazowy
  if (d.rodzaj === "kociol-gazowy") {
    punkty.push({ id: "gaz", tytul: "Dotacja na kocioł gazowy", status: "uwaga", opis: "Na stronie programu Czyste Powietrze (Na co i ile?) nie ma kotła gazowego wśród dofinansowanych źródeł ciepła. Jeśli oferta obiecuje taką dotację – zapytaj o podstawę.", link: { tekst: "Na co i ile? – czystepowietrze.gov.pl", href: ZRODLA.cpNaCoIIle.url } });
  }
  if (/dotacj|dofinans|czyste powietrze/.test(opis)) {
    punkty.push({ id: "dotacja", tytul: "Obietnica dotacji", status: "info", opis: "Decyzję o dotacji podejmuje wojewódzki fundusz (WFOŚiGW) – wykonawca nie może jej zagwarantować. Nie podpisuj pełnomocnictw bez jasnych zasad.", link: { tekst: "Kto może dostać dotację", href: "/faq#czyste-powietrze-dla-kogo" } });
  }
  if (/zaliczk|przedplat|zadatek/.test(opis)) {
    punkty.push({ id: "zaliczka", tytul: "Zaliczka", status: "uwaga", opis: "Oferta wspomina o zaliczce. W programie Czyste Powietrze prefinansowanie jest dostępne tylko przez operatora (gminę) – wykonawca nie wypłaca dotacji.", pytanie: "Jaka jest wysokość zaliczki, za co i na jakich warunkach zwrotu?", link: { tekst: "Prefinansowanie – FAQ", href: "/faq#prefinansowanie" } });
  }
  return punkty;
}

/** Liczba w polu formularza: „8,5”, „12 600 zł” → liczba; puste lub niepoprawne → null. */
export function liczbaZPola(v: unknown, maks: number): number | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\s ]/g, "").replace(/zł|kw/gi, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n <= maks ? n : null;
}
