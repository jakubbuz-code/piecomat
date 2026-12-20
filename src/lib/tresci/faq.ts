/**
 * FAQ Piecomatu – jedna struktura danych dla strony /faq, danych JSON-LD (FAQPage) i asystenta (baza wiedzy).
 *
 * Zasady redakcyjne („Nie zgadujemy”):
 *  - każda liczba, kwota i zasada programu ma źródło (pole `zrodla`: oficjalna strona + data sprawdzenia),
 *  - czego nie potwierdziliśmy, opisujemy jako „do weryfikacji” (pole `doWeryfikacji`),
 *  - odpowiedź to bezpieczny podzbiór Markdown z ./mdx.ts (akapity, listy `- `, **pogrubienie**, linki).
 * Test faq.test.ts pilnuje, by odpowiedź z cyfrą miała źródło.
 */
import { parsujMdx, type Blok, type Inline } from "./mdx";
import { ZRODLA, type Zrodlo } from "./zrodla";

export const GRUPY_FAQ = [
  { id: "dobor", nazwa: "Dobór i moc" },
  { id: "pompy", nazwa: "Pompy ciepła" },
  { id: "paliwa", nazwa: "Pellet, drewno i gaz" },
  { id: "koszty", nazwa: "Koszty i rachunki" },
  { id: "dotacje", nazwa: "Czyste Powietrze i inne dotacje" },
  { id: "montaz", nazwa: "Montaż i instalator" },
  { id: "piecomat", nazwa: "Piecomat – jak działa" },
  { id: "dane", nazwa: "Dane osobowe" },
] as const;

export type GrupaFaq = (typeof GRUPY_FAQ)[number]["id"];

export interface PytanieFaq {
  /** Kotwica w adresie: /faq#id. Bez zmian po publikacji (linki z asystenta i poradników). */
  id: string;
  grupa: GrupaFaq;
  pytanie: string;
  /** Odpowiedź w bezpiecznym podzbiorze Markdown. */
  odpowiedz: string;
  zrodla: Zrodlo[];
  /** Dodatkowe słowa dla wyszukiwarki i asystenta (synonimy, potoczne nazwy). */
  slowa?: string[];
  /** Część odpowiedzi czeka na potwierdzenie w oficjalnym źródle. */
  doWeryfikacji?: boolean;
}

const z = ZRODLA;

export const FAQ: PytanieFaq[] = [
  // ───────── Dobór i moc ─────────
  {
    id: "jaka-moc-zrodla-ciepla",
    grupa: "dobor",
    pytanie: "Jakiej mocy źródło ciepła potrzebuje mój dom?",
    odpowiedz: `To zależy od domu, a nie od urządzenia: powierzchni i kubatury, ocieplenia, okien, lokalizacji i tego, czy podgrzewasz wodę użytkową. Nie ma jednej liczby „na metr”, która pasuje do każdego budynku.

W [doborze Piecomatu](/dobor) podajesz dane domu, a my pokazujemy przedział mocy i to, co założyliśmy, gdy czegoś nie wiedziałeś. Ostateczną moc potwierdza instalator po oględzinach albo audytor w audycie energetycznym.`,
    zrodla: [],
    slowa: ["moc", "kW", "zapotrzebowanie", "ile kW", "dobór mocy"],
  },
  {
    id: "za-duza-moc",
    grupa: "dobor",
    pytanie: "Czy lepiej kupić urządzenie z zapasem mocy?",
    odpowiedz: `Zwykle nie. Źródło o zbyt dużej mocy częściej się włącza i wyłącza, pracuje mniej sprawnie i szybciej się zużywa, a kosztuje więcej na starcie. Zbyt mała moc z kolei nie utrzyma komfortu w mrozy.

Dlatego warto znać przedział mocy wyliczony dla Twojego domu i zapytać instalatora, z czego wynika moc w jego ofercie. Więcej w poradniku [Jak dobrać moc źródła ciepła](/poradniki/jak-dobrac-moc-zrodla-ciepla).`,
    zrodla: [],
    slowa: ["zapas", "przewymiarowanie", "za duża moc", "taktowanie"],
  },
  {
    id: "jak-liczy-sie-moc",
    grupa: "dobor",
    pytanie: "Skąd wiadomo, że moc w ofercie jest dobrze policzona?",
    odpowiedz: `Dobra oferta mówi, **jak** policzono moc: z audytu energetycznego, z obliczeń zapotrzebowania na ciepło (projektowego obciążenia cieplnego), z dotychczasowego zużycia paliwa albo „na oko”. Ta ostatnia metoda jest najmniej pewna.

Jeśli w ofercie jest tylko liczba kW bez uzasadnienia – zapytaj o metodę. Możesz też porównać ją z przedziałem z [doboru](/dobor) albo użyć narzędzia [Sprawdź ofertę instalatora](/sprawdz-oferte).`,
    zrodla: [],
    slowa: ["obliczenia", "OZC", "obciążenie cieplne", "audyt", "metoda"],
  },
  {
    id: "docieplenie-przed-wymiana",
    grupa: "dobor",
    pytanie: "Najpierw docieplić dom czy wymienić źródło ciepła?",
    odpowiedz: `Kolejność ma znaczenie dla mocy. Po dociepleniu dom potrzebuje mniej ciepła, więc urządzenie dobrane do domu „przed” może okazać się za duże. Jeśli planujesz oba etapy, powiedz o tym instalatorowi i dobierz moc do stanu po termomodernizacji.

Program Czyste Powietrze finansuje zarówno wymianę źródła ciepła, jak i prace termomodernizacyjne – zakres i stawki są na stronie [Na co i ile?](${z.cpNaCoIIle.url}).`,
    zrodla: [z.cpNaCoIIle],
    slowa: ["termomodernizacja", "ocieplenie", "kolejność prac", "okna"],
  },
  {
    id: "ciepla-woda-uzytkowa",
    grupa: "dobor",
    pytanie: "Czy moc trzeba powiększyć o ciepłą wodę?",
    odpowiedz: `Podgrzewanie wody użytkowej wpływa na dobór urządzenia i zasobnika. Ile dokładnie – zależy od liczby domowników, sposobu korzystania z wody i schematu producenta danego urządzenia. Nie podajemy tu stałego dodatku „na wodę”, bo nie ma jednej wartości dla wszystkich.

W doborze zaznacz, czy urządzenie ma grzać wodę, a w ofercie sprawdź, czy jest zasobnik i jakiej pojemności.`,
    zrodla: [],
    slowa: ["CWU", "ciepła woda", "zasobnik", "bojler"],
  },

  // ───────── Pompy ciepła ─────────
  {
    id: "pompa-ciepla-stary-dom",
    grupa: "pompy",
    pytanie: "Czy pompa ciepła sprawdzi się w starszym domu z grzejnikami?",
    odpowiedz: `Może, ale wymaga to sprawdzenia. Pompa ciepła pracuje najkorzystniej przy niskiej temperaturze zasilania, więc liczy się stan ocieplenia i to, czy grzejniki dadzą radę ogrzać dom chłodniejszą wodą. W słabo ocieplonym domu z małymi grzejnikami rachunki mogą być wyższe, niż się spodziewasz.

Zapytaj instalatora, na jaką temperaturę zasilania dobrał pompę i czy sprawdził grzejniki. Porównaj też technologie w [porównaniu źródeł ciepła](/porownaj/zrodla-ciepla).`,
    zrodla: [],
    slowa: ["stary dom", "grzejniki", "temperatura zasilania", "nieocieplony"],
  },
  {
    id: "pompa-powietrze-woda-czy-gruntowa",
    grupa: "pompy",
    pytanie: "Pompa powietrze-woda czy gruntowa?",
    odpowiedz: `Pompa gruntowa pobiera ciepło z gruntu, więc zwykle pracuje stabilniej w mrozy, ale wymaga odwiertów lub kolektora poziomego i kosztuje więcej na starcie. Pompa powietrze-woda jest prostsza w montażu i tańsza w zakupie, a jej sprawność bardziej zależy od temperatury powietrza.

W programie Czyste Powietrze obie mają osobne kwoty maksymalne – aktualne wartości są na stronie [Na co i ile?](${z.cpNaCoIIle.url}) i w pytaniu [Ile dotacji na pompę ciepła](/faq#ile-dotacji-pompa-ciepla).`,
    zrodla: [z.cpNaCoIIle],
    slowa: ["gruntowa", "powietrzna", "odwiert", "split", "monoblok"],
  },
  {
    id: "co-to-scop",
    grupa: "pompy",
    pytanie: "Co to jest SCOP i dlaczego ma znaczenie?",
    odpowiedz: `SCOP to sezonowy współczynnik efektywności – mówi, ile ciepła pompa daje średnio w sezonie grzewczym z jednej jednostki energii elektrycznej. Im wyższy, tym niższe rachunki przy tym samym zapotrzebowaniu domu.

Wartość SCOP podaje producent w karcie produktu dla określonych warunków (klimat, temperatura zasilania). Porównuj pompy przy tych samych warunkach i bierz liczby z dokumentacji producenta, nie z reklamy.`,
    zrodla: [],
    slowa: ["SCOP", "COP", "sprawność", "efektywność", "współczynnik"],
  },
  {
    id: "pompa-ciepla-halas",
    grupa: "pompy",
    pytanie: "Czy jednostka zewnętrzna pompy ciepła jest głośna?",
    odpowiedz: `Każda jednostka zewnętrzna wydaje dźwięk, a jego poziom zależy od modelu, mocy, trybu pracy i miejsca montażu. Producent podaje poziom mocy akustycznej w karcie produktu.

Przed montażem ustal z instalatorem miejsce jednostki: odległość od okien sypialni i granicy działki oraz to, czy ściany nie będą odbijać dźwięku.`,
    zrodla: [],
    slowa: ["hałas", "głośna", "decybele", "sąsiad", "jednostka zewnętrzna"],
  },
  {
    id: "pompa-ciepla-trzy-fazy",
    grupa: "pompy",
    pytanie: "Czy do pompy ciepła potrzebuję zasilania trójfazowego?",
    odpowiedz: `Zależy od modelu – część pomp jest jednofazowa, część wymaga trzech faz. Informację podaje producent w dokumentacji. W karcie produktu w Piecomacie pokazujemy to pole, a gdy nie mamy danych – oznaczamy je „do weryfikacji”.

Sprawdź też moc przyłączeniową w umowie z dostawcą prądu; instalator powinien to uwzględnić w ofercie.`,
    zrodla: [],
    slowa: ["trzy fazy", "siła", "przyłącze", "zasilanie", "400V"],
  },
  {
    id: "pompa-ciepla-bufor",
    grupa: "pompy",
    pytanie: "Czy do pompy ciepła zawsze potrzebny jest bufor?",
    odpowiedz: `Nie zawsze. To, czy bufor (zbiornik buforowy) jest wymagany, zalecany, czy zbędny, wynika ze schematu producenta danego modelu i z instalacji w Twoim domu. W zestawach Piecomatu elementy „wymagane” przez producenta dodajemy automatycznie, a „zalecane” możesz zaznaczyć sam.

Jeśli w ofercie nie ma bufora albo jest, a nie wiesz dlaczego – zapytaj, na jakim schemacie producenta oparto ofertę.`,
    zrodla: [],
    slowa: ["bufor", "zbiornik buforowy", "sprzęgło", "schemat"],
  },

  // ───────── Pellet, drewno i gaz ─────────
  {
    id: "kociol-na-pellet-czy-pompa",
    grupa: "paliwa",
    pytanie: "Kocioł na pellet czy pompa ciepła?",
    odpowiedz: `Obie technologie mogą dobrze działać, ale w innych warunkach. Kocioł na pellet jest mniej wrażliwy na stan instalacji i grzejniki, ale potrzebuje komina, miejsca na paliwo i regularnej obsługi. Pompa ciepła działa niemal bez obsługi i nie potrzebuje komina, lecz lubi dobrze ocieplony dom i niską temperaturę zasilania.

Szczegóły w poradniku [Pompa ciepła czy kocioł na pellet](/poradniki/pompa-ciepla-czy-kociol-na-pellet), a koszty w latach w [porównaniu źródeł ciepła](/porownaj/zrodla-ciepla).`,
    zrodla: [],
    slowa: ["pellet", "peleciak", "porównanie", "co wybrać"],
  },
  {
    id: "komin-nowy-kociol",
    grupa: "paliwa",
    pytanie: "Czy przy nowym kotle muszę robić coś z kominem?",
    odpowiedz: `Często tak. Nowoczesne kotły mają chłodniejsze i bardziej wilgotne spaliny, a stary murowany komin bez wkładu może się od tego niszczyć lub źle ciągnąć. Wymagania wobec komina podaje producent kotła w instrukcji montażu – w Piecomacie dzielimy je na wymagane i zalecane, a brak danych oznaczamy „do weryfikacji”.

Stan komina ocenia kominiarz. Więcej w poradniku [Komin a nowy kocioł](/poradniki/komin-a-nowy-kociol).`,
    zrodla: [],
    slowa: ["komin", "wkład kominowy", "kominiarz", "ciąg"],
  },
  {
    id: "kociol-zgazowujacy-drewno",
    grupa: "paliwa",
    pytanie: "Czy kocioł zgazowujący drewno jest objęty dotacją?",
    odpowiedz: `Tak – kocioł zgazowujący drewno jest na liście kosztów kwalifikowanych programu Czyste Powietrze, pod warunkiem że jest na liście ZUM. Maksymalne kwoty dotacji (według strony programu, stan na dzień sprawdzenia): **8 200 zł** na poziomie podstawowym, **14 350 zł** na podwyższonym i **20 500 zł** na najwyższym – [Na co i ile?](${z.cpNaCoIIle.url}).

Kwota maksymalna to górna granica – faktyczna dotacja zależy też od procentu kosztów kwalifikowanych na Twoim poziomie.`,
    zrodla: [z.cpNaCoIIle, z.listaZum],
    slowa: ["drewno", "zgazowujący", "kocioł na drewno", "dotacja"],
  },
  {
    id: "ile-dotacji-kociol-pellet",
    grupa: "paliwa",
    pytanie: "Ile dotacji można dostać na kocioł na pellet?",
    odpowiedz: `Według strony programu Czyste Powietrze maksymalna dotacja na kocioł na pellet drzewny wynosi **8 200 zł** (poziom podstawowy), **14 350 zł** (podwyższony) i **20 500 zł** (najwyższy) – [Na co i ile?](${z.cpNaCoIIle.url}). Kocioł musi być na [liście ZUM](${z.listaZum.url}).

Ostateczną kwotę ustala wojewódzki fundusz po rozpatrzeniu wniosku.`,
    zrodla: [z.cpNaCoIIle, z.listaZum],
    slowa: ["pellet", "dotacja", "kwota", "ile", "dofinansowanie kotła"],
  },
  {
    id: "kociol-gazowy-dotacja",
    grupa: "paliwa",
    pytanie: "Czy na kocioł gazowy dostanę dotację z Czystego Powietrza?",
    odpowiedz: `Na oficjalnej stronie [Na co i ile?](${z.cpNaCoIIle.url}) w dniu sprawdzenia nie ma kotła gazowego wśród dofinansowanych źródeł ciepła. W kalkulatorze Piecomatu kocioł gazowy oznaczamy jako niekwalifikowany do tego programu.

Jeśli ktoś obiecuje Ci dotację z Czystego Powietrza na kocioł gazowy – poproś o wskazanie podstawy w dokumentach programu.`,
    zrodla: [z.cpNaCoIIle],
    slowa: ["gaz", "kocioł gazowy", "kondensacyjny", "dotacja na gaz"],
  },
  {
    id: "ogrzewanie-elektryczne-2027",
    grupa: "paliwa",
    pytanie: "Czy po 2026 roku dostanę dotację na ogrzewanie elektryczne (np. kocioł elektryczny, maty)?",
    odpowiedz: `NFOŚiGW zapowiedział, że po 2026 r. wsparcie dla ogrzewania elektrycznego w programie Czyste Powietrze obejmie wyłącznie pompy ciepła ([komunikat z 14.07.2026](${z.nfosZmiany2026.url})). W kalkulatorze Piecomatu przyjmujemy, że od 1.01.2027 inne ogrzewanie elektryczne nie jest dofinansowane.

Przed decyzją sprawdź aktualne dokumenty programu – [Dokumenty obowiązujące](${z.cpDokumenty.url}).`,
    zrodla: [z.nfosZmiany2026, z.cpDokumenty],
    slowa: ["elektryczne", "kocioł elektryczny", "maty grzewcze", "promienniki", "2027"],
  },

  // ───────── Koszty i rachunki ─────────
  {
    id: "ile-kosztuje-ogrzewanie-pompa",
    grupa: "koszty",
    pytanie: "Ile będzie kosztować ogrzewanie domu pompą ciepła?",
    odpowiedz: `Policzysz to sam z trzech danych: roczne zapotrzebowanie domu na ciepło (kWh), sezonowa efektywność pompy (SCOP z karty producenta) i Twoja cena prądu (zł za kWh z rachunku, z opłatami dystrybucyjnymi).

- Zużycie prądu ≈ zapotrzebowanie na ciepło ÷ SCOP.
- Koszt ≈ zużycie prądu × cena za kWh.

Nie podajemy „średniego rachunku”, bo zależy od domu, taryfy i pogody. W [porównaniu źródeł ciepła](/porownaj/zrodla-ciepla) wpiszesz własne ceny energii. Szczegóły: [Ile kosztuje ogrzewanie pompą ciepła – jak policzyć](/poradniki/ile-kosztuje-ogrzewanie-pompa-ciepla).`,
    zrodla: [],
    slowa: ["rachunki", "koszt ogrzewania", "prąd", "ile zapłacę", "eksploatacja"],
  },
  {
    id: "ile-kosztuje-montaz",
    grupa: "koszty",
    pytanie: "Ile kosztuje pompa ciepła lub kocioł z montażem?",
    odpowiedz: `Cena zależy od modelu, mocy, osprzętu wymaganego przez producenta i zakresu prac w Twoim domu. W Piecomacie pokazujemy cenę zestawu tylko wtedy, gdy mamy cennik – w przeciwnym razie piszemy „wycena po kontakcie” albo „do weryfikacji”. Dane pokazowe oznaczamy etykietą „demo”.

Zanim podpiszesz umowę, porównaj zakres ofert: ta sama kwota może obejmować zupełnie inne prace. Pomoże w tym [Sprawdź ofertę instalatora](/sprawdz-oferte).`,
    zrodla: [],
    slowa: ["cena", "koszt", "montaż", "wycena", "ile kosztuje"],
  },
  {
    id: "co-wplywa-na-cene-oferty",
    grupa: "koszty",
    pytanie: "Dlaczego oferty na to samo urządzenie tak się różnią?",
    odpowiedz: `Najczęściej różnią się zakresem, a nie ceną urządzenia: jedna oferta ma bufor, zasobnik, naczynie wzbiorcze, sterownik, demontaż starego kotła i uruchomienie, a druga tylko „urządzenie z montażem”. Różnią się też warunki gwarancji i przeglądów.

Porównuj oferty pozycja po pozycji – listę kontrolną znajdziesz w poradniku [Jak czytać ofertę instalatora](/poradniki/jak-czytac-oferte-instalatora).`,
    zrodla: [],
    slowa: ["porównanie ofert", "różnica w cenie", "zakres", "kosztorys"],
  },
  {
    id: "koszty-w-latach",
    grupa: "koszty",
    pytanie: "Jak porównać koszty różnych źródeł ciepła w dłuższym okresie?",
    odpowiedz: `Liczy się suma: zakup i montaż, minus dotacja, plus paliwo lub prąd, przeglądy i serwis przez kolejne lata. Tańsze w zakupie urządzenie może być droższe po kilku sezonach – i odwrotnie.

W Piecomacie wykres „Co się opłaca po latach” liczy to na Twoich założeniach cen energii. Ceny paliw i prądu zmieniają się, dlatego możesz je wpisać sam.`,
    zrodla: [],
    slowa: ["opłacalność", "zwrot", "po latach", "TCO", "koszt całkowity"],
  },

  // ───────── Czyste Powietrze i inne dotacje ─────────
  {
    id: "czyste-powietrze-dla-kogo",
    grupa: "dotacje",
    pytanie: "Kto może dostać dotację z programu Czyste Powietrze?",
    odpowiedz: `Według strony programu: osoby fizyczne, które są właścicielami lub współwłaścicielami domu jednorodzinnego albo lokalu w budynku jednorodzinnym z wyodrębnioną księgą wieczystą – co do zasady od co najmniej 3 lat. Od 20.07.2026 okres ten skrócono do 1 roku m.in. dla osób, które mają co najmniej 50% udziałów nabytych kupnem, darowizną lub umową dożywocia od wstępnych; wyjątkami są też spadek i zasiedzenie ([Dla kogo?](${z.cpDlaKogo.url})).

Osoba, która była już beneficjentem programu w innym budynku, nie może ubiegać się ponownie (dotyczy wniosków od 22.04.2024) – [Dla kogo?](${z.cpDlaKogo.url}).`,
    zrodla: [z.cpDlaKogo],
    slowa: ["kto", "warunki", "właściciel", "własność", "uprawniony", "3 lata"],
  },
  {
    id: "czyste-powietrze-poziomy",
    grupa: "dotacje",
    pytanie: "Jakie są poziomy dofinansowania w Czystym Powietrzu?",
    odpowiedz: `Program ma trzy poziomy: **podstawowy – do 40%**, **podwyższony – do 70%** i **najwyższy – do 100%** kosztów kwalifikowanych ([Na co i ile?](${z.cpNaCoIIle.url})). Poziom zależy od dochodu w gospodarstwie domowym.

Najwyższy poziom dotyczy tylko budynku, w którym zapotrzebowanie na energię do ogrzewania przekracza 140 kWh/(m²·rok) ([Dla kogo?](${z.cpDlaKogo.url})).`,
    zrodla: [z.cpNaCoIIle, z.cpDlaKogo],
    slowa: ["poziom", "procent", "40", "70", "100", "intensywność"],
  },
  {
    id: "czyste-powietrze-progi-dochodowe",
    grupa: "dotacje",
    pytanie: "Jakie są progi dochodowe w Czystym Powietrzu?",
    odpowiedz: `Według tabeli na stronie [Dla kogo?](${z.cpDlaKogo.url}) (stan na dzień sprawdzenia):

- poziom podstawowy – dochód roczny beneficjenta do **135 000 zł**,
- poziom podwyższony – dochód miesięczny na osobę do **2 250 zł** (gospodarstwo wieloosobowe) lub **3 150 zł** (jednoosobowe),
- poziom najwyższy – dochód miesięczny na osobę do **1 300 zł** (wieloosobowe) lub **1 800 zł** (jednoosobowe), albo prawo do określonych zasiłków (stały, okresowy, rodzinny, specjalny zasiłek opiekuńczy).

Strona wymienia też limity przychodu z działalności gospodarczej. Sposób liczenia dochodu opisują [dokumenty programu](${z.cpDokumenty.url}) – w razie wątpliwości zapytaj swój WFOŚiGW.`,
    zrodla: [z.cpDlaKogo, z.cpDokumenty],
    slowa: ["dochód", "próg", "zarobki", "ile mogę zarabiać", "kryterium dochodowe"],
  },
  {
    id: "ile-dotacji-pompa-ciepla",
    grupa: "dotacje",
    pytanie: "Ile dotacji można dostać na pompę ciepła?",
    odpowiedz: `Maksymalne kwoty według strony programu ([Na co i ile?](${z.cpNaCoIIle.url}), stan na dzień sprawdzenia; poziom podstawowy / podwyższony / najwyższy):

- pompa ciepła powietrze-woda: **12 600 zł / 22 000 zł / 31 500 zł**,
- pompa ciepła powietrze-woda o podwyższonej klasie efektywności: **14 080 zł / 24 640 zł / 35 200 zł**,
- gruntowa pompa ciepła: **18 000 zł / 31 500 zł / 45 000 zł**.

Pompa musi być na [liście ZUM](${z.listaZum.url}) w dniu wystawienia faktury. Kwota maksymalna to górny limit – faktyczna dotacja zależy od kosztów kwalifikowanych i procentu dla Twojego poziomu. Decyzję podejmuje fundusz.`,
    zrodla: [z.cpNaCoIIle, z.listaZum],
    slowa: ["pompa ciepła", "dotacja", "kwota", "ile", "dofinansowanie pompy"],
  },
  {
    id: "lista-zum",
    grupa: "dotacje",
    pytanie: "Co to jest lista ZUM i jak sprawdzić, czy urządzenie na niej jest?",
    odpowiedz: `Lista ZUM (Zielonych Urządzeń i Materiałów) to wykaz urządzeń i materiałów spełniających wymagania techniczne programu Czyste Powietrze. Prowadzi ją Instytut Ochrony Środowiska – PIB na zlecenie NFOŚiGW. Urządzenie wyszukasz po parametrach albo po identyfikatorze; jest też wyszukiwarka urządzeń zawieszonych i usuniętych ([lista-zum.ios.edu.pl](${z.listaZum.url})).

Według strony programu pompy ciepła i kotły muszą być na liście ZUM w dniu wystawienia faktury ([Na co i ile?](${z.cpNaCoIIle.url})). Status ZUM w Piecomacie ma datę sprawdzenia – ale wiążąca jest wyszukiwarka ZUM.`,
    zrodla: [z.listaZum, z.cpNaCoIIle],
    slowa: ["ZUM", "lista zielonych urządzeń", "IOŚ", "czy jest na liście"],
  },
  {
    id: "audyt-energetyczny",
    grupa: "dotacje",
    pytanie: "Czy do Czystego Powietrza potrzebny jest audyt energetyczny?",
    odpowiedz: `Według strony programu w nowej wersji programu obowiązkowy jest audyt energetyczny i dokument podsumowujący audyt oraz świadectwo charakterystyki energetycznej – szczegóły, kiedy i w jakim zakresie, są na stronie [Na co i ile?](${z.cpNaCoIIle.url}) i w [dokumentach programu](${z.cpDokumenty.url}).

Zapowiadany „bon na audyt” – **do weryfikacji**: nie znaleźliśmy w oficjalnych źródłach potwierdzenia, że już działa. Sprawdź u operatora w gminie lub na stronie programu.`,
    zrodla: [z.cpNaCoIIle, z.cpDokumenty],
    slowa: ["audyt", "świadectwo energetyczne", "bon na audyt", "audytor"],
    doWeryfikacji: true,
  },
  {
    id: "gdzie-zlozyc-wniosek",
    grupa: "dotacje",
    pytanie: "Gdzie i jak złożyć wniosek o dotację Czyste Powietrze?",
    odpowiedz: `Według strony programu:

- **z pomocą operatora (gminy)** – obowiązkowo przy prefinansowaniu i przy najwyższym poziomie dofinansowania, opcjonalnie przy podwyższonym bez prefinansowania,
- w pozostałych przypadkach – samodzielnie na gov.pl albo w urzędzie (WFOŚiGW lub gminie).

Wniosek składa się do wojewódzkiego funduszu właściwego dla lokalizacji budynku – [Jak złożyć wniosek](${z.cpZlozWniosek.url}), [lista WFOŚiGW](${z.cpWfos.url}). Infolinia programu: 22 340 40 80, dni robocze 8:00–16:00 ([czystepowietrze.gov.pl](${z.cpGlowna.url})).`,
    zrodla: [z.cpZlozWniosek, z.cpWfos, z.cpGlowna],
    slowa: ["wniosek", "gdzie złożyć", "gmina", "operator", "WFOŚiGW", "infolinia", "gov.pl"],
  },
  {
    id: "prefinansowanie",
    grupa: "dotacje",
    pytanie: "Co to jest prefinansowanie i kiedy mogę z niego skorzystać?",
    odpowiedz: `Prefinansowanie to wypłata części dotacji przed zakończeniem prac (zaliczka z programu). Według strony programu jest dostępne **tylko przez operatora**, czyli gminę, która przystąpiła do programu ([Dla kogo?](${z.cpDlaKogo.url}), [Jak złożyć wniosek](${z.cpZlozWniosek.url})). Od 20.07.2026 czas na prace objęte zaliczką wydłużono ze 120 do 180 dni ([komunikat NFOŚiGW](${z.nfosZmiany2026.url})).

Uwaga na wykonawców, którzy biorą od Ciebie zaliczkę „na poczet dotacji” – zapytaj, na jakiej podstawie.`,
    zrodla: [z.cpDlaKogo, z.cpZlozWniosek, z.nfosZmiany2026],
    slowa: ["zaliczka", "prefinansowanie", "operator", "gmina", "180 dni"],
  },
  {
    id: "zmiany-czyste-powietrze-2026",
    grupa: "dotacje",
    pytanie: "Co zmieniło się w Czystym Powietrzu w 2026 roku?",
    odpowiedz: `Według komunikatu NFOŚiGW zmiany obowiązują od 20.07.2026 ([gov.pl](${z.nfosZmiany2026.url})):

- nowe wyjątki od zasady 3 lat własności,
- dodatkowe 10% wsparcia na wybrane prace termomodernizacyjne,
- wydłużenie czasu na prace objęte zaliczką ze 120 do 180 dni,
- więcej osób uprawnionych do potwierdzania wykonanych prac,
- po 2026 r. wsparcie ogrzewania elektrycznego obejmie wyłącznie pompy ciepła.

Kwot dla pomp ciepła i kotłów ten komunikat nie zmienia. Zapowiedzi dalszych zmian w programie – **do weryfikacji** po publikacji [dokumentów programu](${z.cpDokumenty.url}).`,
    zrodla: [z.nfosZmiany2026, z.cpDokumenty],
    slowa: ["zmiany", "2026", "nowe zasady", "lipiec", "reforma", "2027"],
    doWeryfikacji: true,
  },
  {
    id: "zaczac-prace-przed-wnioskiem",
    grupa: "dotacje",
    pytanie: "Czy mogę zacząć prace albo kupić urządzenie przed złożeniem wniosku?",
    odpowiedz: `**Do weryfikacji.** Od tego, kiedy poniesiesz koszty, zależy, czy będą kwalifikowane – a zasady opisuje regulamin programu, którego treści nie streszczamy z pamięci. Zanim podpiszesz umowę z wykonawcą lub zapłacisz fakturę, sprawdź [dokumenty programu](${z.cpDokumenty.url}) albo zapytaj swój WFOŚiGW lub infolinię programu.`,
    zrodla: [z.cpDokumenty],
    slowa: ["przed wnioskiem", "koszty kwalifikowane", "faktura", "kiedy zacząć"],
    doWeryfikacji: true,
  },
  {
    id: "inne-dotacje",
    grupa: "dotacje",
    pytanie: "Czy są inne dotacje na wymianę ogrzewania niż Czyste Powietrze?",
    odpowiedz: `Bywają programy gminne i wojewódzkie oraz ulga termomodernizacyjna w podatku dochodowym. Ich zasady (i to, czy można je łączyć z Czystym Powietrzem) różnią się i często się zmieniają – **do weryfikacji** w Twojej gminie, urzędzie skarbowym i dokumentach programu. Nie podajemy tu kwot, których nie potwierdziliśmy w oficjalnym źródle.`,
    zrodla: [],
    slowa: ["ulga termomodernizacyjna", "program gminny", "Moje Ciepło", "łączenie dotacji"],
    doWeryfikacji: true,
  },
  {
    id: "kto-decyduje-o-dotacji",
    grupa: "dotacje",
    pytanie: "Czy Piecomat albo instalator może zagwarantować mi dotację?",
    odpowiedz: `Nie. Decyzję o dofinansowaniu podejmuje wojewódzki fundusz ochrony środowiska, który przyjmuje i rozlicza wnioski ([lista WFOŚiGW](${z.cpWfos.url})). Nasz kalkulator pokazuje tylko szacunek. Piecomat to serwis prywatnej firmy, niezwiązany z programem ani z NFOŚiGW. Nie składamy wniosków za klientów i nie bierzemy pełnomocnictw.`,
    zrodla: [z.cpWfos],
    slowa: ["gwarancja dotacji", "pełnomocnictwo", "kto decyduje", "fundusz"],
  },

  // ───────── Montaż i instalator ─────────
  {
    id: "jak-wybrac-instalatora",
    grupa: "montaz",
    pytanie: "Jak wybrać rzetelnego instalatora?",
    odpowiedz: `Kilka prostych testów:

- oferta na piśmie, z modelem, mocą i listą elementów, a nie „pompa z montażem”,
- uzasadnienie mocy (z czego wynika),
- warunki gwarancji producenta i to, kto robi przeglądy,
- jasne zasady płatności – ostrożnie z wysokimi zaliczkami,
- firma z adresem, NIP i opiniami, które da się sprawdzić.

Strona programu poświęca wyborowi wykonawcy osobny krok – [Instrukcja krok po kroku](${z.cpKroki.url}).`,
    zrodla: [z.cpKroki],
    slowa: ["instalator", "wykonawca", "firma", "rzetelny", "oszuści"],
  },
  {
    id: "co-powinno-byc-w-ofercie",
    grupa: "montaz",
    pytanie: "Co powinno być w ofercie na pompę ciepła lub kocioł?",
    odpowiedz: `Co najmniej: producent i dokładny model, moc i sposób jej obliczenia, status na liście ZUM (jeśli chcesz dotacji), lista osprzętu (bufor, zasobnik wody, naczynie, sterownik, zawory) zgodna ze schematem producenta, zakres prac (demontaż starego źródła, instalacja, uruchomienie, ewentualnie komin lub przyłącze elektryczne), cena brutto, termin, gwarancja i przeglądy.

Wklej ofertę w [Sprawdź ofertę instalatora](/sprawdz-oferte) – dostaniesz listę pytań do wykonawcy.`,
    zrodla: [],
    slowa: ["oferta", "kosztorys", "co sprawdzić", "zakres prac"],
  },
  {
    id: "gwarancja-przeglady",
    grupa: "montaz",
    pytanie: "Czy przeglądy są potrzebne do zachowania gwarancji?",
    odpowiedz: `Często tak – producenci uzależniają gwarancję od uruchomienia przez autoryzowany serwis i okresowych przeglądów. Warunki są w karcie gwarancyjnej konkretnego modelu, dlatego nie podajemy jednego interwału dla wszystkich. Zapytaj instalatora, kto i jak często robi przeglądy i ile kosztują.`,
    zrodla: [],
    slowa: ["gwarancja", "przegląd", "serwis", "uruchomienie"],
  },
  {
    id: "zdjecia-do-wyceny",
    grupa: "montaz",
    pytanie: "Jakie zdjęcia przygotować, żeby wycena była dokładniejsza?",
    odpowiedz: `Przydają się: obecny kocioł z tabliczką znamionową, kotłownia, przyłącze komina, grzejniki lub rozdzielacz podłogówki, licznik prądu i miejsce na jednostkę zewnętrzną pompy. Po wysłaniu zapytania w Piecomacie dostaniesz link do dosłania zdjęć.`,
    zrodla: [],
    slowa: ["zdjęcia", "kotłownia", "oględziny", "wycena"],
  },

  // ───────── Piecomat – jak działa ─────────
  {
    id: "czym-jest-piecomat",
    grupa: "piecomat",
    pytanie: "Czym jest Piecomat?",
    odpowiedz: `Piecomat pomaga dobrać źródło ciepła do domu, porównać technologie i modele, policzyć koszty w latach i sprawdzić ofertę instalatora – zanim podpiszesz umowę. Zasada: **nie zgadujemy**. Każda liczba ma źródło, a czego nie wiemy, oznaczamy „do weryfikacji”. Więcej na stronie [O nas](/o-nas).

Piecomat to serwis prywatnej firmy, niezwiązany z programem Czyste Powietrze ani z NFOŚiGW.`,
    zrodla: [],
    slowa: ["Piecomat", "co to", "o serwisie", "kim jesteście"],
  },
  {
    id: "na-czym-zarabia-piecomat",
    grupa: "piecomat",
    pytanie: "Na czym zarabia Piecomat i czy to wpływa na ranking?",
    odpowiedz: `Mamy dwa osobne źródła przychodu: linki partnerskie do sklepów (zawsze oznaczone „link partnerski”) oraz opłaty od instalatorów za umówione spotkania z klientem (potwierdzone przez klienta; gdy klient zaprzeczy, opłata nie jest naliczana albo wraca do instalatora). Płatna widoczność nie wpływa na dobór ani ranking – pilnuje tego automatyczny test w kodzie serwisu.`,
    zrodla: [],
    slowa: ["zarabiacie", "reklama", "ranking", "niezależność", "afiliacja", "link partnerski"],
  },
  {
    id: "komu-trafia-zapytanie",
    grupa: "piecomat",
    pytanie: "Komu trafia moje zapytanie o montaż?",
    odpowiedz: `Jednemu instalatorowi z Twojego powiatu – zapytania nie sprzedajemy kilku firmom naraz. Jeśli instalator nie przyjmie zapytania w wyznaczonym czasie, może trafić do kolejnego. Dane kontaktowe instalator widzi dopiero po przyjęciu zapytania.`,
    zrodla: [],
    slowa: ["zapytanie", "lead", "telefony", "ile firm", "wyłączność"],
  },
  {
    id: "do-weryfikacji-znaczenie",
    grupa: "piecomat",
    pytanie: "Co oznacza etykieta „do weryfikacji” i „demo”?",
    odpowiedz: `„Do weryfikacji” znaczy: nie mamy tej wartości potwierdzonej w dokumentacji producenta lub w oficjalnym źródle, więc jej nie zgadujemy. „Demo” oznacza dane pokazowe – przykład działania serwisu, a nie prawdziwą ofertę lub cenę.`,
    zrodla: [],
    slowa: ["do weryfikacji", "demo", "brak danych", "etykieta"],
  },
  {
    id: "asystent-jak-dziala",
    grupa: "piecomat",
    pytanie: "Jak działa asystent Piecomatu?",
    odpowiedz: `[Asystent](/asystent) odpowiada wyłącznie na podstawie zweryfikowanej bazy wiedzy Piecomatu – tego FAQ, poradników i danych o dotacjach – i zawsze podaje link do źródła. Gdy czegoś nie ma w bazie, mówi wprost „do weryfikacji”. Asystent może się mylić, a decyzję o dotacji podejmuje fundusz.`,
    zrodla: [],
    slowa: ["asystent", "czat", "AI", "sztuczna inteligencja"],
  },

  // ───────── Dane osobowe ─────────
  {
    id: "jakie-dane-zbieracie",
    grupa: "dane",
    pytanie: "Jakie dane osobowe zbiera Piecomat?",
    odpowiedz: `Tylko te, które są potrzebne do konkretnej usługi: przy zapytaniu o montaż – imię, telefon, opcjonalnie e-mail, kod pocztowy i dane o domu; przy poradniku PDF – e-mail. Dobór, kalkulatory i asystent działają bez podawania danych kontaktowych. Szczegóły w [polityce prywatności](/polityka-prywatnosci).`,
    zrodla: [],
    slowa: ["dane osobowe", "RODO", "telefon", "e-mail", "prywatność"],
  },
  {
    id: "asystent-dane",
    grupa: "dane",
    pytanie: "Czy asystent zapisuje moje pytania?",
    odpowiedz: `Nie zapisujemy treści pytań do asystenta. Adres IP służy tylko jako klucz limitu zapytań w pamięci serwera i nie trafia do bazy. Gdy asystent korzysta z modelu językowego, wycinamy z pytania numery telefonów, adresy e-mail i ciągi cyfr przypominające numery dokumentów. Mimo to nie wpisuj w pytaniu danych osobowych.`,
    zrodla: [],
    slowa: ["asystent", "zapis", "historia", "prywatność", "AI"],
  },
  {
    id: "usuniecie-danych",
    grupa: "dane",
    pytanie: "Jak usunąć swoje dane z Piecomatu?",
    odpowiedz: `Masz prawo do dostępu do danych, ich poprawienia i usunięcia. Sposób kontaktu i okresy przechowywania danych opisuje [polityka prywatności](/polityka-prywatnosci). Po usunięciu zostaje tylko anonimowa statystyka.`,
    zrodla: [],
    slowa: ["usunięcie danych", "RODO", "prawo do bycia zapomnianym", "anonimizacja"],
  },
  {
    id: "cookies",
    grupa: "dane",
    pytanie: "Czy Piecomat używa plików cookies do statystyk?",
    odpowiedz: `Statystyki działają dopiero po Twojej zgodzie w banerze cookies. Bez zgody korzystamy tylko z plików niezbędnych do działania strony. Zgodę możesz zmienić w każdej chwili.`,
    zrodla: [],
    slowa: ["cookies", "ciasteczka", "statystyki", "analityka", "zgoda"],
  },
];

export const pytanieFaq = (id: string) => FAQ.find((p) => p.id === id);
export const nazwaGrupy = (g: GrupaFaq) => GRUPY_FAQ.find((x) => x.id === g)?.nazwa ?? g;

/** Odpowiedź jako bloki do wyświetlenia (TrescMdx). Rzuca przy niedozwolonym znaczniku lub linku. */
export const blokiOdpowiedzi = (p: PytanieFaq): Blok[] => parsujMdx(p.odpowiedz).bloki;

const tekstInline = (t: Inline[]) => t.map((e) => e.t).join("");

/** Odpowiedź jako czysty tekst (JSON-LD, asystent, wyszukiwarka). */
export function tekstOdpowiedzi(p: PytanieFaq): string {
  return blokiOdpowiedzi(p)
    .map((b) => (b.typ === "akapit" ? tekstInline(b.tresc) : b.typ === "lista" ? b.elementy.map((e) => `- ${tekstInline(e)}`).join("\n") : "tekst" in b ? b.tekst : ""))
    .filter(Boolean)
    .join("\n\n");
}

/** Dane strukturalne FAQPage (schema.org). */
export function faqJsonLd(pytania: PytanieFaq[] = FAQ) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: pytania.map((p) => ({
      "@type": "Question",
      name: p.pytanie,
      acceptedAnswer: { "@type": "Answer", text: tekstOdpowiedzi(p) },
    })),
  };
}
