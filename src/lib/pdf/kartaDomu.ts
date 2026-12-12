import "server-only";
import { kw, kwota, DO_WERYFIKACJI } from "@/lib/format";
import { etykietyDomu } from "@/lib/parametry";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { etykietyPaliw } from "@/lib/silnik/wspolczynniki";
import type { wycenaZParametrow } from "@/lib/wycenaZParametrow";
import type { ProduktPrzewodnika, ZakresMocy } from "@/components/strona/przewodnikLogika";
import { K } from "./wycena";
import { nowyPdf } from "./wspolne";

type Dane = Awaited<ReturnType<typeof wycenaZParametrow>>;

export interface WejscieKartyDomu {
  d: Dane;
  zakres: ZakresMocy | null;
  propozycje: ProduktPrzewodnika[];
  /** Etykieta priorytetu klienta albo null. */
  priorytet: string | null;
  nowyDom: boolean;
  /** Link powrotny do przewodnika z wypełnionymi odpowiedziami. */
  linkPowrotny: string;
  linkOgledzin: string;
  /** Skąd są wskaźniki W/m² (nadzór / spec / demo / brak) – etykieta do przypisu. */
  zrodloWskaznikow: string;
}

/** Pytania do instalatora – treść jakościowa (bez liczb), do decyzji klienta. */
export const PYTANIA_DO_INSTALATORA = [
  "Jak policzy Pan/Pani moc urządzenia dla mojego domu i czy pokaże obliczenia?",
  "Czy obecne grzejniki lub podłogówka wystarczą przy nowym źródle ciepła?",
  "Co dokładnie obejmuje cena: demontaż, osprzęt, komin, uruchomienie, odbiór?",
  "Jaka jest gwarancja na urządzenie i na montaż, kto robi przeglądy?",
  "Czy urządzenie jest na liście ZUM i czy pomoże Pan/Pani przy wniosku o dotację?",
];

/** Co przygotować przed oględzinami (skraca wizytę). */
export const CO_SPRAWDZIC = [
  "Zdjęcie kotłowni (miejsce na nowe urządzenie, dojście).",
  "Zdjęcie komina i informacja, czy ma wkład (przy kotłach na paliwo stałe).",
  "Zdjęcie tabliczki znamionowej obecnego kotła.",
  "Rachunki za opał lub prąd z ostatniego sezonu (jeśli masz).",
  "Rzut lub opis domu: ogrzewana powierzchnia, liczba pięter.",
];

/** Karta domu PDF: odpowiedzi przewodnika, moc jako zakres, 3 propozycje, lista pytań. Bez danych osobowych. */
export async function pdfKartyDomu(w: WejscieKartyDomu, teraz = new Date()): Promise<Uint8Array> {
  const { d } = w;
  const demo = Boolean(d.lok?.demo || d.wynik.demo || w.propozycje.some((p) => p.demo));
  const { doc, u } = await nowyPdf({
    tytul: "Karta Twojego domu",
    podtytul: "Przygotowana {data} na podstawie Twoich odpowiedzi. To szacunek – moc i zestaw potwierdza instalator po oględzinach.",
    demo, teraz, opisStopki: "Karta domu",
  });
  if (demo) u.tekst("Karta zawiera dane pokazowe (demo).", { rozmiar: 9, bold: true, kolor: K.zar, odstep: 2 });

  u.naglowek("Dom");
  const rok = przedzialyRokuBudowy.find((p) => p.klucz === d.dane.rokBudowy)?.etykieta ?? "nie wiem";
  u.wiersz("Lokalizacja", d.lok ? `${d.lok.kod} ${d.lok.gmina}, pow. ${d.lok.powiat}${d.lok.demo ? " (demo)" : ""}` : d.dane.kodPocztowy ? `${d.dane.kodPocztowy} (kod nierozpoznany)` : "nie podano");
  u.wiersz("Ogrzewanie dziś", w.nowyDom ? "nowy dom, bez ogrzewania" : d.dane.paliwo === "nie_wiem" ? "nie podano" : etykietyPaliw[d.dane.paliwo].etykieta);
  u.wiersz("Powierzchnia ogrzewana", d.dane.metraz ? `${d.dane.metraz} m²` : "nie wiem");
  u.wiersz("Rok budowy", rok);
  u.wiersz("Ocieplenie", etykietyDomu.ocieplenie[d.dane.ocieplenie]);
  if (d.dane.osoby) u.wiersz("Domownicy (ciepła woda)", String(d.dane.osoby));
  if (w.priorytet) u.wiersz("Najważniejsze dla Ciebie", w.priorytet);
  u.wiersz("Strefa klimatyczna", d.lok?.strefa ? String(d.lok.strefa) : DO_WERYFIKACJI);

  u.naglowek("Moc grzewcza");
  u.wiersz("Zakres mocy (szacunek)", w.zakres ? `${w.zakres.od}–${w.zakres.do} kW` : DO_WERYFIKACJI, { bold: true, pod: `Przedział wskaźnika zapotrzebowania na ciepło dla roku budowy, pomnożony przez metraż. Źródło wskaźników: ${w.zrodloWskaznikow}.` });
  u.wiersz("Szacunek środkowy", kw(d.wynik.mocKw), { pod: `C.O.: ${kw(d.wynik.mocCoKw)}; C.W.U.: ${d.wynik.cwu.mocKw == null ? DO_WERYFIKACJI : kw(d.wynik.cwu.mocKw)}${d.wynik.demo ? " (część pokazowa – demo)" : ""}.` });
  u.wiersz("Zasobnik ciepłej wody", d.wynik.cwu.zasobnikL == null ? DO_WERYFIKACJI : `${d.wynik.cwu.zasobnikL} l`);
  if (d.wynik.powodyWeryfikacji.length) u.tekst(`Do weryfikacji: ${d.wynik.powodyWeryfikacji.join(" ")}`, { rozmiar: 9, kolor: K.bursztyn });

  u.naglowek("W Twojej okolicy");
  const p = d.rekomendowana ? d.przepisyKategorii[d.rekomendowana] : null;
  u.wiersz("Przepisy antysmogowe", !d.lok ? "podaj kod pocztowy" : p ? (p.status === "dozwolone" ? "bez ograniczeń dla polecanego źródła" : p.status === "niedozwolone" ? `ograniczenia – ${p.powod}` : `do weryfikacji – ${p.powod}`) : DO_WERYFIKACJI);
  u.wiersz("Instalator w powiecie", d.inst ? `${d.inst.nazwa}${d.inst.demo ? " (demo)" : ""}` : d.lok ? "do ustalenia – dobierzemy ręcznie" : "podaj kod pocztowy");

  u.naglowek("Trzy propozycje urządzeń");
  if (!w.propozycje.length) u.tekst("W katalogu nie ma jeszcze modelu z zakresem mocy dla Twojego domu. Instalator dobierze urządzenie po oględzinach.", { kolor: K.szary });
  for (const x of w.propozycje) {
    u.wiersz(`${x.nazwa}${x.demo ? " (demo)" : ""}`, x.cenaOd != null ? `od ${kwota(x.cenaOd)}` : "wycena po kontakcie", {
      pod: `${x.kategoriaNazwa}${x.mocKw != null ? ` · ${kw(x.mocKw)}` : ""}${x.listaZum === "tak" ? " · lista ZUM" : ""}. Cena: najniższa znana oferta sklepu, bez montażu.`,
    });
  }
  u.tekst("Kolejność wg Twojego priorytetu i danych z kart producentów. Płatne wyróżnienia nie wpływają na propozycje.", { rozmiar: 8.5, kolor: K.szary });

  if (d.wynik.zalozenia.length) {
    u.naglowek("Co założyliśmy");
    for (const z of d.wynik.zalozenia) u.tekst(`• ${z}`, { rozmiar: 9 });
  }
  u.naglowek("Pytania do instalatora");
  for (const t of PYTANIA_DO_INSTALATORA) u.tekst(`• ${t}`, { rozmiar: 9.5 });
  u.naglowek("Przed oględzinami przygotuj");
  for (const t of CO_SPRAWDZIC) u.tekst(`• ${t}`, { rozmiar: 9.5 });

  u.naglowek("Wróć do swoich odpowiedzi");
  u.tekst(w.linkPowrotny, { rozmiar: 9, kolor: K.zar });
  u.tekst("Umów bezpłatne oględziny (dane domu będą już wpisane):", { rozmiar: 9.5, odstep: 0 });
  u.tekst(w.linkOgledzin, { rozmiar: 9, kolor: K.zar });
  u.tekst("Twoje dane dostanie tylko jeden instalator z Twojego powiatu, w wybranej przez Ciebie porze.", { rozmiar: 9, kolor: K.szary });
  return doc.save();
}
