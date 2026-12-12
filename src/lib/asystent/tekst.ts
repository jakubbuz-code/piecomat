/**
 * Prosta obróbka polskiego tekstu do wyszukiwania (bez zależności):
 * małe litery, usunięcie znaków diakrytycznych, podział na słowa, odrzucenie słów pomocniczych
 * i „rdzeń” – obcięcie typowych końcówek fleksyjnych (pompa, pompy, pompę, pompą → pomp).
 * To celowo uproszczony stemming: ma łączyć odmiany, a nie być poprawny językowo.
 */

const DIAKRYTYKI: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

export function normalizuj(s: string): string {
  return s.toLowerCase().replace(/[ąćęłńóśźż]/g, (c) => DIAKRYTYKI[c]).normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

/** Słowa bez znaczenia dla wyszukiwania (po normalizacji). */
export const SLOWA_POMOCNICZE = new Set(
  ("a aby ale albo ani az bo by byc byl byla bylo czy czyli dla do gdy gdzie go i ich ile im jak jaka jaki jakie jakiej jakim jest jestem jesli juz ja ja ktora ktore ktory ktorych lub ma mam mi mnie moge moj moja moje mozna mu na nad nam nas nie niz o od oraz po pod przez przy sa sie sobie ta tak tam te tego tej ten to tu tych tylko ty u w we wiec wszystko z za ze zeby co mi czym kiedy prosze powiedz chce chcialbym chcialabym potrzebuje moim mojego mojej moich swoj swoja swoje warto trzeba musze bedzie beda jakas jakis jakos ktos cos witam dzien dobry dziekuje pytanie pytam mozesz mozecie prosze sprawdz").split(" "),
);

/** Końcówki od najdłuższej; obcinamy jedną, jeśli rdzeń zostanie co najmniej 3-znakowy. */
const KONCOWKI = [
  "owaniami", "owaniach", "owania", "owanie", "owaniu", "ościami", "ościach", "osciami", "osciach",
  "iejszy", "iejsza", "iejsze", "ejszy", "ejsza", "ejsze",
  "ami", "ach", "owi", "owie", "ego", "emu", "ych", "ymi", "imi", "iem", "ich", "ego", "owa", "owe", "owy", "owej", "owych", "owym", "osci", "osc",
  "om", "ow", "ej", "em", "ie", "ia", "iu", "io", "ym", "im", "y", "i", "a", "e", "o", "u",
].map(normalizuj).sort((a, b) => b.length - a.length);

export function rdzen(slowo: string): string {
  if (/^\d/.test(slowo)) return slowo;
  for (const k of KONCOWKI) {
    if (slowo.length - k.length >= 3 && slowo.endsWith(k)) return slowo.slice(0, -k.length);
  }
  return slowo;
}

/** Synonimy i skróty sprowadzane do jednego rdzenia (po normalizacji, przed obcięciem końcówek). */
const SYNONIMY: Record<string, string[]> = {
  dotac: ["dotacja", "dotacje", "dotacji", "dotacje", "dofinansowanie", "dofinansowania", "dofinansowaniu", "doplata", "doplaty", "doplate", "wsparcie", "wsparcia", "dofinansowac", "dotowana", "dotowany"],
  kociol: ["piec", "pieca", "piecem", "piecu", "kociol", "kotla", "kotle", "kotlem", "kotly", "kotlow", "kotlami", "kotlach"],
  pomp: ["pc", "pompa", "pompy", "pompe", "pompa", "pompie", "pompami", "pomp", "pompach"],
  czystepowietrz: ["cp"],
  kosztuj: ["koszt", "koszty", "kosztow", "kosztuje", "kosztuja", "kosztowac", "cena", "ceny", "cene", "cenie", "drogo", "tanio", "placi", "zaplace", "zaplacic", "rachunek", "rachunki", "rachunkow"],
  zum: ["zum", "zielonych"],
  wniosek: ["wniosek", "wniosku", "wnioski", "wnioskow", "aplikowac", "zlozyc", "zlozenie"],
  dochod: ["dochod", "dochodu", "dochody", "dochodow", "zarobki", "zarabiam", "zarabiac", "pensja", "przychod"],
  dostac: ["dostac", "dostane", "dostaniemy", "dostanie", "dostaje", "otrzymac", "otrzymam", "otrzymamy", "uzyskac", "uzyskam"],
  instalator: ["instalator", "instalatora", "instalatorzy", "instalatorow", "wykonawca", "wykonawcy", "wykonawcow", "firma", "firmy", "fachowiec", "monter"],
};
const MAPA_SYNONIMOW = new Map<string, string>();
for (const [cel, lista] of Object.entries(SYNONIMY)) for (const s of lista) MAPA_SYNONIMOW.set(s, cel);

/** Łączenie „czyste powietrze” w jedno pojęcie (najczęstsza fraza w pytaniach). */
const FRAZY: [RegExp, string][] = [
  [/czyst\w*\s+powietrz\w*/g, " czystepowietrze "],
  [/pomp\w*\s+ciepl\w*/g, " pompa ciepla "],
  [/powietrze[\s-]+woda/g, " powietrzewoda "],
];

export function slowa(s: string): string[] {
  let t = normalizuj(s);
  for (const [re, zam] of FRAZY) t = t.replace(re, zam);
  return t.split(/[^a-z0-9]+/).filter((w) => w.length > 0);
}

/** Rdzenie znaczących słów (bez słów pomocniczych i jednoliterowych). */
export function rdzenie(s: string): string[] {
  const wynik: string[] = [];
  for (const w of slowa(s)) {
    if (SLOWA_POMOCNICZE.has(w) || (w.length < 2 && !/\d/.test(w))) continue;
    const syn = MAPA_SYNONIMOW.get(w);
    wynik.push(syn ?? (w === "czystepowietrze" ? "czystepowietrz" : rdzen(w)));
  }
  return wynik;
}
