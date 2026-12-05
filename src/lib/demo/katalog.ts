import type { DefinicjaAtrybutu, Kategoria, Osprzet, Produkt } from "@/lib/typy";

/** Taksonomia (sekcja 4). Poziom A = pełny dobór i wycena, B = ankieta i wycena po kontakcie. */
export const kategorie: Kategoria[] = [
  { slug: "pompa-ciepla-powietrze-woda", nazwa: "Pompy ciepła powietrze-woda", grupa: "Pompy ciepła", ikona: "pompa", poziom: "A", sprzedazBezMontazu: false, opisKrotki: "Monoblok i split, do grzejników i podłogówki" },
  { slug: "pompa-ciepla-gruntowa", nazwa: "Pompy ciepła gruntowe", grupa: "Pompy ciepła", ikona: "pompa", poziom: "A", sprzedazBezMontazu: false, opisKrotki: "Z odwiertem lub kolektorem poziomym" },
  { slug: "pompa-ciepla-powietrze-powietrze", nazwa: "Pompy ciepła powietrze-powietrze", grupa: "Pompy ciepła", ikona: "klima", poziom: "A", sprzedazBezMontazu: false, opisKrotki: "Ogrzewanie powietrzem" },
  { slug: "kociol-pellet", nazwa: "Kotły na pellet", grupa: "Kotły na biomasę", ikona: "plomien", poziom: "A", sprzedazBezMontazu: true, opisKrotki: "Automatyczne podawanie paliwa" },
  { slug: "kociol-zgazowujacy-drewno", nazwa: "Kotły zgazowujące drewno", grupa: "Kotły na biomasę", ikona: "drewno", poziom: "A", sprzedazBezMontazu: true, opisKrotki: "Ręczny załadunek, zwykle z buforem" },
  { slug: "kociol-drewno-pellet", nazwa: "Kotły hybrydowe drewno + pellet", grupa: "Kotły na biomasę", ikona: "drewno", poziom: "A", sprzedazBezMontazu: true, opisKrotki: "Dwa paliwa w jednym kotle" },
  { slug: "klimatyzacja-split", nazwa: "Klimatyzacja z grzaniem", grupa: "Klimatyzacja", ikona: "klima", poziom: "B", sprzedazBezMontazu: false, opisKrotki: "Split i multi-split" },
  { slug: "kociol-ekogroszek", nazwa: "Kotły na ekogroszek (klasa 5)", grupa: "Kotły na węgiel", ikona: "plomien", poziom: "B", sprzedazBezMontazu: true, opisKrotki: "Tylko ekoprojekt / klasa 5" },
  { slug: "kociol-gazowy", nazwa: "Kotły gazowe kondensacyjne", grupa: "Gaz i olej", ikona: "gaz", poziom: "B", sprzedazBezMontazu: false, opisKrotki: "Wymaga gazu sieciowego lub zbiornika" },
  { slug: "kociol-olejowy", nazwa: "Kotły olejowe", grupa: "Gaz i olej", ikona: "gaz", poziom: "B", sprzedazBezMontazu: false, opisKrotki: "Ze zbiornikiem oleju" },
  { slug: "ogrzewanie-elektryczne", nazwa: "Kotły i ogrzewanie elektryczne", grupa: "Elektryczne", ikona: "prad", poziom: "B", sprzedazBezMontazu: true, opisKrotki: "Kotły elektryczne, piece akumulacyjne" },
  { slug: "kominek-plaszcz-wodny", nazwa: "Kominki z płaszczem wodnym", grupa: "Kominki i piece", ikona: "kominek", poziom: "B", sprzedazBezMontazu: false, opisKrotki: "Podłączone do instalacji C.O." },
];

export const kategoria = (slug: string) => kategorie.find((k) => k.slug === slug);

/** Definicje atrybutów per kategoria (sekcja 5). Wartości – tylko z dokumentów producenta. */
const atrybutyPomp: DefinicjaAtrybutu[] = [
  { klucz: "scop35", etykieta: "SCOP przy 35°C", kierunek: "wiecej_lepiej" },
  { klucz: "scop55", etykieta: "SCOP przy 55°C", kierunek: "wiecej_lepiej" },
  { klucz: "klasa3555", etykieta: "Klasa energetyczna 35/55" },
  { klucz: "czynnik", etykieta: "Czynnik chłodniczy" },
  { klucz: "glosnosc", etykieta: "Głośność", jednostka: "dB(A)", kierunek: "mniej_lepiej" },
  { klucz: "tMin", etykieta: "Min. temperatura pracy", jednostka: "°C", kierunek: "mniej_lepiej" },
  { klucz: "tZasMax", etykieta: "Maks. temperatura zasilania", jednostka: "°C", kierunek: "wiecej_lepiej" },
  { klucz: "fgaz", etykieta: "Montaż wymaga uprawnień F-gaz" },
  { klucz: "odleglosci", etykieta: "Odległości montażowe jedn. zewn." },
];
const atrybutyKotlow: DefinicjaAtrybutu[] = [
  { klucz: "sprawnosc", etykieta: "Sprawność", jednostka: "%", kierunek: "wiecej_lepiej" },
  { klucz: "zasobnik", etykieta: "Pojemność zasobnika / komory", jednostka: "l", kierunek: "wiecej_lepiej" },
  { klucz: "czasPracy", etykieta: "Czas pracy na załadunku", jednostka: "h", kierunek: "wiecej_lepiej" },
  { klucz: "podajnik", etykieta: "Podajnik" },
  { klucz: "paliwo", etykieta: "Paliwo" },
  { klucz: "bufor", etykieta: "Wymóg bufora wg producenta" },
  { klucz: "buforL", etykieta: "Pojemność bufora wg producenta", jednostka: "l" },
];
export const atrybutyKategorii: Record<string, DefinicjaAtrybutu[]> = {
  "pompa-ciepla-powietrze-woda": atrybutyPomp,
  "pompa-ciepla-gruntowa": atrybutyPomp,
  "kociol-pellet": atrybutyKotlow,
  "kociol-zgazowujacy-drewno": atrybutyKotlow,
  "kociol-drewno-pellet": atrybutyKotlow,
  "kociol-gazowy": [
    { klucz: "sprawnosc", etykieta: "Sprawność", jednostka: "%", kierunek: "wiecej_lepiej" },
    { klucz: "typ", etykieta: "Typ" },
    { klucz: "przylacze", etykieta: "Wymagania przyłącza" },
    { klucz: "lps", etykieta: "System powietrzno-spalinowy" },
  ],
};

/** Klucze wymagań kominowych (sekcja 5a). */
export const kluczeKominowe: { klucz: string; etykieta: string }[] = [
  { klucz: "ciag", etykieta: "Wymagany ciąg kominowy (min / max)" },
  { klucz: "miarkownik", etykieta: "Regulator ciągu (miarkownik)" },
  { klucz: "przekroj", etykieta: "Min. przekrój / średnica przewodu" },
  { klucz: "wysokosc", etykieta: "Min. wysokość komina" },
  { klucz: "tSpalin", etykieta: "Temperatura spalin" },
  { klucz: "wklad", etykieta: "Wkład kominowy" },
  { klucz: "czopuch", etykieta: "Czopuch (średnica, długość, spadek)" },
  { klucz: "wentylacja", etykieta: "Wentylacja kotłowni" },
];

const pusteKominowe = () => kluczeKominowe.map((k) => ({ ...k, wartosc: null, poziom: "do_weryfikacji" as const }));

/** Dane startowe z sekcji 5c: tylko nazwy, bez parametrów, status „do weryfikacji”. */
const seed: [string, string, string, boolean?][] = [
  ["Defro", "Smart EkoPell 16", "kociol-pellet"],
  ["Defro", "Evopell 12", "kociol-pellet"],
  ["Defro", "Firewood 19", "kociol-zgazowujacy-drewno"],
  ["Defro", "Optima HG 25", "kociol-zgazowujacy-drewno", true],
  ["Defro", "Firewood Duo 15/24", "kociol-drewno-pellet", true],
  ["Kotłospaw", "SlimKo Plus 16", "kociol-pellet", true],
  ["Kotłospaw", "InPell 15", "kociol-pellet"],
  ["Kotłospaw", "DrewKo 18/24", "kociol-zgazowujacy-drewno"],
  ["Kotłospaw", "DrewKo Hybrid 12/24", "kociol-drewno-pellet"],
  ["Kamen", "Pellet Kompakt LUX 17", "kociol-pellet"],
  ["Kamen", "Pellet Kompakt 25", "kociol-pellet"],
  ["Kamen", "DRX 15/20", "kociol-zgazowujacy-drewno", true],
  ["Kamen", "DRX Duo 15/20", "kociol-drewno-pellet", true],
  ["SAS", "BIO COMPACT 15", "kociol-pellet", true],
  ["SAS", "BIO EFEKT 23", "kociol-pellet", true],
  ["SAS", "VARMO PLUS 20", "kociol-pellet", true],
  ["SAS", "GREEN PLUS 23", "kociol-pellet", true],
  ["SAS", "BIO GREEN PLUS 15/23", "kociol-drewno-pellet", true],
];

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const produktySeed: Produkt[] = seed.map(([producent, model, kat, katDoWer]) => ({
  slug: slugify(`${producent}-${model}`),
  producent,
  model,
  kategoria: kat,
  kategoriaDoWeryfikacji: katDoWer ?? false,
  klasa: null,
  mocKw: null,
  zakresMocy: null,
  cenaBrutto: null,
  zrodloCeny: null,
  gwarancjaLata: null,
  listaZum: "nieznane",
  ekoprojekt: "nieznane",
  wymaga3Faz: "nieznane",
  atrybuty: {},
  wymogiKominowe: pusteKominowe(),
  dokumenty: [],
  opis: null,
  zalety: [],
  wady: [],
  ocena: null,
  licencjaZdjec: "czerwony",
  status: "do_weryfikacji",
  demo: false,
}));

/**
 * Produkty pokazowe – FIKCYJNE, wyłącznie do podglądu ekranów w fazie A.
 * Producent „DemoTherm” nie istnieje. Liczby nie pochodzą z żadnego dokumentu.
 */
type DemoDef = Omit<Produkt, "slug" | "producent" | "status" | "demo" | "licencjaZdjec" | "dokumenty" | "wymogiKominowe" | "kategoriaDoWeryfikacji"> & { komin?: boolean };
const d = (p: DemoDef): Produkt => ({
  ...p,
  slug: slugify(`demotherm-${p.model}`),
  producent: "DemoTherm",
  kategoriaDoWeryfikacji: false,
  status: "do_weryfikacji",
  demo: true,
  licencjaZdjec: "czerwony",
  dokumenty: [
    { rodzaj: "Karta techniczna", nazwa: "Karta techniczna (demo)", url: null },
    { rodzaj: "DTR / instrukcja montażu", nazwa: "DTR (demo)", url: null },
  ],
  wymogiKominowe: p.komin
    ? [
        { klucz: "ciag", etykieta: "Wymagany ciąg kominowy (min / max)", wartosc: "demo: 10–20 Pa", poziom: "musi" },
        { klucz: "miarkownik", etykieta: "Regulator ciągu (miarkownik)", wartosc: "demo: zalecany", poziom: "powinno" },
        { klucz: "wklad", etykieta: "Wkład kominowy", wartosc: "demo: kwasoodporny, izolowany", poziom: "musi" },
        { klucz: "czopuch", etykieta: "Czopuch (średnica, długość, spadek)", wartosc: null, poziom: "do_weryfikacji" },
        { klucz: "wentylacja", etykieta: "Wentylacja kotłowni", wartosc: "demo: nawiew i wywiew", poziom: "musi" },
      ]
    : kluczeKominowe.map((k) => ({ ...k, wartosc: null, poziom: "nie_dotyczy" as const })),
});

const produktyDemo: Produkt[] = [
  d({ model: "Pellet 12", kategoria: "kociol-pellet", klasa: "budzet", mocKw: 12, zakresMocy: [3.6, 12], cenaBrutto: 14990, zrodloCeny: "demo", gwarancjaLata: 3, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "nie", komin: true, atrybuty: { sprawnosc: 90, zasobnik: 160, czasPracy: 48, podajnik: "ślimakowy", paliwo: "pellet", bufor: "nie", buforL: null }, opis: "Prosty kocioł pokazowy z zasobnikiem z boku.", zalety: ["Niska cena", "Mały gabaryt"], wady: ["Krótsza gwarancja"], ocena: 3.8 }),
  d({ model: "Pellet 16", kategoria: "kociol-pellet", klasa: "srednia", mocKw: 16, zakresMocy: [4.8, 16], cenaBrutto: 19490, zrodloCeny: "demo", gwarancjaLata: 5, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "nie", komin: true, atrybuty: { sprawnosc: 92, zasobnik: 250, czasPracy: 72, podajnik: "ślimakowy", paliwo: "pellet", bufor: "nie", buforL: null }, opis: "Kocioł pokazowy z automatycznym czyszczeniem palnika.", zalety: ["Duży zasobnik", "Sterowanie przez internet"], wady: ["Wyższa cena od wersji budżetowej"], ocena: 4.3 }),
  d({ model: "Pellet 20 Premium", kategoria: "kociol-pellet", klasa: "premium", mocKw: 20, zakresMocy: [6, 20], cenaBrutto: 28900, zrodloCeny: "demo", gwarancjaLata: 7, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "nie", komin: true, atrybuty: { sprawnosc: 94, zasobnik: 330, czasPracy: 96, podajnik: "ślimakowy", paliwo: "pellet", bufor: "nie", buforL: null }, opis: "Kocioł pokazowy z najdłuższą gwarancją w zestawieniu.", zalety: ["Najdłuższa gwarancja", "Automatyczne odpopielanie"], wady: ["Najwyższa cena"], ocena: 4.6 }),
  d({ model: "Pellet 25", kategoria: "kociol-pellet", klasa: "srednia", mocKw: 25, zakresMocy: [7.5, 25], cenaBrutto: 23900, zrodloCeny: "demo", gwarancjaLata: 5, listaZum: "nie", ekoprojekt: "tak", wymaga3Faz: "nie", komin: true, atrybuty: { sprawnosc: 91, zasobnik: 300, czasPracy: 60, podajnik: "ślimakowy", paliwo: "pellet", bufor: "nie", buforL: null }, opis: "Większy kocioł pokazowy dla dużych domów.", zalety: ["Wysoka moc"], wady: ["Brak na liście ZUM (demo)"], ocena: 3.9 }),
  d({ model: "Wood 18", kategoria: "kociol-zgazowujacy-drewno", klasa: "srednia", mocKw: 18, zakresMocy: [9, 18], cenaBrutto: 17900, zrodloCeny: "demo", gwarancjaLata: 5, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "nie", komin: true, atrybuty: { sprawnosc: 89, zasobnik: 110, czasPracy: 6, podajnik: "brak", paliwo: "drewno", bufor: "tak", buforL: 1000 }, opis: "Kocioł pokazowy zgazowujący drewno.", zalety: ["Tanie paliwo"], wady: ["Ręczny załadunek", "Wymaga bufora"], ocena: 3.7 }),
  d({ model: "Air 8 Monoblok", kategoria: "pompa-ciepla-powietrze-woda", klasa: "budzet", mocKw: 8, zakresMocy: [3, 8], cenaBrutto: 27900, zrodloCeny: "demo", gwarancjaLata: 3, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "nie", atrybuty: { scop35: 4.4, scop55: 3.3, klasa3555: "A+++/A++", czynnik: "R32", glosnosc: 55, tMin: -20, tZasMax: 60, fgaz: "tak", odleglosci: null }, opis: "Pompa pokazowa dla małych, ocieplonych domów.", zalety: ["Niska cena", "Zasilanie 1-fazowe"], wady: ["Głośniejsza jednostka"], ocena: 3.9 }),
  d({ model: "Air 10 Monoblok", kategoria: "pompa-ciepla-powietrze-woda", klasa: "srednia", mocKw: 10, zakresMocy: [4, 10], cenaBrutto: 34900, zrodloCeny: "demo", gwarancjaLata: 5, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "nie", atrybuty: { scop35: 4.8, scop55: 3.5, klasa3555: "A+++/A++", czynnik: "R290", glosnosc: 50, tMin: -25, tZasMax: 70, fgaz: "nie", odleglosci: null }, opis: "Pompa pokazowa z naturalnym czynnikiem.", zalety: ["Wysoka temp. zasilania – pasuje do grzejników"], wady: ["Wymaga miejsca przy ścianie"], ocena: 4.4 }),
  d({ model: "Air 12 Split Premium", kategoria: "pompa-ciepla-powietrze-woda", klasa: "premium", mocKw: 12, zakresMocy: [5, 12], cenaBrutto: 46900, zrodloCeny: "demo", gwarancjaLata: 7, listaZum: "tak", ekoprojekt: "tak", wymaga3Faz: "tak", atrybuty: { scop35: 5.1, scop55: 3.8, klasa3555: "A+++/A+++", czynnik: "R32", glosnosc: 46, tMin: -28, tZasMax: 65, fgaz: "tak", odleglosci: null }, opis: "Pompa pokazowa typu split z jednostką wewnętrzną.", zalety: ["Najcichsza", "Najwyższy SCOP"], wady: ["Montaż wymaga F-gaz", "Zasilanie 3-fazowe"], ocena: 4.7 }),
  d({ model: "Gaz 24 Kondens", kategoria: "kociol-gazowy", klasa: "srednia", mocKw: 24, zakresMocy: [3, 24], cenaBrutto: 8900, zrodloCeny: "demo", gwarancjaLata: 5, listaZum: "nie", ekoprojekt: "tak", wymaga3Faz: "nie", atrybuty: { sprawnosc: 98, typ: "jednofunkcyjny", przylacze: "gaz sieciowy", lps: "koncentryczny 60/100" }, opis: "Kocioł pokazowy kondensacyjny.", zalety: ["Niski koszt zakupu"], wady: ["Bez dotacji"], ocena: 4.0 }),
];

export const produkty: Produkt[] = [...produktyDemo, ...produktySeed];
export const produkt = (slug: string) => produkty.find((p) => p.slug === slug);
export const produktyKategorii = (kat: string) => produkty.filter((p) => p.kategoria === kat);

/** Osprzęt pokazowy (fikcyjne ceny). */
export const osprzet: Osprzet[] = [
  { slug: "zasobnik-cwu-200", nazwa: "Zasobnik C.W.U. 200 l (demo)", rodzaj: "zasobnik", klasa: "srednia", cenaBrutto: 2890, jednostka: "szt.", demo: true },
  { slug: "zasobnik-cwu-200-p", nazwa: "Zasobnik C.W.U. 200 l emaliowany, wężownica powiększona (demo)", rodzaj: "zasobnik", klasa: "premium", cenaBrutto: 3990, jednostka: "szt.", demo: true },
  { slug: "zasobnik-cwu-200-b", nazwa: "Zasobnik C.W.U. 200 l (demo, budżet)", rodzaj: "zasobnik", klasa: "budzet", cenaBrutto: 2190, jednostka: "szt.", demo: true },
  { slug: "zawor-4d", nazwa: "Zawór czterodrogowy z siłownikiem (demo)", rodzaj: "zawor", klasa: "srednia", cenaBrutto: 690, jednostka: "kpl.", demo: true },
  { slug: "grupa-pompowa", nazwa: "Grupa pompowa z pompą elektroniczną (demo)", rodzaj: "pompa", klasa: "srednia", cenaBrutto: 1290, jednostka: "kpl.", demo: true },
  { slug: "naczynie-25", nazwa: "Naczynie wzbiorcze przeponowe (demo)", rodzaj: "naczynie", klasa: "srednia", cenaBrutto: 290, jednostka: "szt.", demo: true },
  { slug: "zawor-bezp", nazwa: "Zestaw zabezpieczeń kotła (demo)", rodzaj: "zabezpieczenie", klasa: "srednia", cenaBrutto: 480, jednostka: "kpl.", demo: true },
  { slug: "wklad-kominowy", nazwa: "Wkład kominowy kwasoodporny izolowany (demo)", rodzaj: "komin", klasa: "srednia", cenaBrutto: 3200, jednostka: "kpl.", demo: true },
  { slug: "miarkownik", nazwa: "Regulator ciągu (demo)", rodzaj: "komin", klasa: "srednia", cenaBrutto: 240, jednostka: "szt.", demo: true },
  { slug: "sprzeglo", nazwa: "Sprzęgło hydrauliczne / bufor 100 l (demo)", rodzaj: "bufor", klasa: "srednia", cenaBrutto: 1890, jednostka: "szt.", demo: true },
];

osprzet.push({ slug: "bufor-1000", nazwa: "Bufor 1000 l z izolacją (demo)", rodzaj: "bufor", klasa: "srednia", cenaBrutto: 4290, jednostka: "szt.", demo: true });

/**
 * Schematy montażowe → reguły doboru (sekcja 8). W fazie A tylko schematy POKAZOWE dla producenta DemoTherm.
 * Reguła jest używana wyłącznie, gdy `zatwierdzony === true` (zatwierdza nadzór techniczny).
 */
export interface RegulaSchematu {
  id: string;
  nazwa: string;
  producent: string;
  kategorie: string[];
  warunki: string;
  elementy: { rodzaj: string; ilosc: number; opis: string }[];
  zrodlo: { dokument: string; strona: number | null; licencja: "zielony" | "zolty" | "czerwony" };
  zatwierdzony: boolean;
  zatwierdzil: string | null;
  demo: boolean;
}

export const regulySchematow: RegulaSchematu[] = [
  {
    id: "s1", nazwa: "Kocioł pellet + zawór 4D + zasobnik C.W.U.", producent: "DemoTherm", kategorie: ["kociol-pellet"],
    warunki: "układ zamknięty, grzejniki lub mieszane",
    elementy: [
      { rodzaj: "zawor", ilosc: 1, opis: "zawór czterodrogowy" }, { rodzaj: "pompa", ilosc: 2, opis: "grupa pompowa C.O. i C.W.U." },
      { rodzaj: "naczynie", ilosc: 1, opis: "naczynie wzbiorcze" }, { rodzaj: "zabezpieczenie", ilosc: 1, opis: "zabezpieczenia kotła" },
      { rodzaj: "zasobnik", ilosc: 1, opis: "zasobnik C.W.U." },
    ],
    zrodlo: { dokument: "Katalog schematów DemoTherm (demo)", strona: 12, licencja: "czerwony" }, zatwierdzony: true, zatwierdzil: "nadzor@demo", demo: true,
  },
  {
    id: "s2", nazwa: "Kocioł zgazowujący + bufor", producent: "DemoTherm", kategorie: ["kociol-zgazowujacy-drewno"],
    warunki: "bufor wymagany przez producenta",
    elementy: [
      { rodzaj: "bufor", ilosc: 1, opis: "bufor ciepła" }, { rodzaj: "zawor", ilosc: 1, opis: "zawór mieszający" },
      { rodzaj: "pompa", ilosc: 2, opis: "pompy obiegowe" }, { rodzaj: "zabezpieczenie", ilosc: 1, opis: "zabezpieczenia kotła" },
      { rodzaj: "zasobnik", ilosc: 1, opis: "zasobnik C.W.U." },
    ],
    zrodlo: { dokument: "DTR DemoTherm Wood (demo)", strona: 31, licencja: "czerwony" }, zatwierdzony: true, zatwierdzil: "nadzor@demo", demo: true,
  },
  {
    id: "s3", nazwa: "Pompa ciepła monoblok + sprzęgło + zasobnik", producent: "DemoTherm", kategorie: ["pompa-ciepla-powietrze-woda"],
    warunki: "grzejniki, podłogówka lub mieszane",
    elementy: [
      { rodzaj: "bufor", ilosc: 1, opis: "sprzęgło hydrauliczne / bufor" }, { rodzaj: "naczynie", ilosc: 1, opis: "naczynie wzbiorcze" },
      { rodzaj: "zasobnik", ilosc: 1, opis: "zasobnik C.W.U. z powiększoną wężownicą" },
    ],
    zrodlo: { dokument: "Instrukcja montażu DemoTherm Air (demo)", strona: 18, licencja: "czerwony" }, zatwierdzony: true, zatwierdzil: "nadzor@demo", demo: true,
  },
  {
    id: "s4", nazwa: "Kocioł gazowy + zasobnik C.W.U.", producent: "DemoTherm", kategorie: ["kociol-gazowy"],
    warunki: "gaz sieciowy",
    elementy: [{ rodzaj: "zasobnik", ilosc: 1, opis: "zasobnik C.W.U." }, { rodzaj: "naczynie", ilosc: 1, opis: "naczynie wzbiorcze" }],
    zrodlo: { dokument: "Instrukcja DemoTherm Gaz (demo)", strona: 9, licencja: "czerwony" }, zatwierdzony: false, zatwierdzil: null, demo: true,
  },
];
