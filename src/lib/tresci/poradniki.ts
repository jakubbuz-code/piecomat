/**
 * Treści poradników (faza A: obiekty TS, w fazie B MDX).
 * Zasada nadrzędna: bez konkretnych liczb, kwot dotacji, cen, współczynników i parametrów.
 * Wszystkie treści to SZKICE do akceptacji.
 */
export interface SekcjaPoradnika { naglowek: string; akapity: string[] }

export interface Poradnik {
  slug: string;
  tytul: string;
  opis: string;
  /** Opis do wyszukiwarek (120–160 znaków), zgodny z treścią poradnika. */
  metaOpis: string;
  status: "szkic – do akceptacji";
  aktualizacja: string;
  sekcje: SekcjaPoradnika[];
  /** Wejście do doboru w treści poradnika. */
  cta: { tekst: string; href: string };
}

export const poradniki: Poradnik[] = [
  {
    slug: "jak-dobrac-moc-zrodla-ciepla",
    tytul: "Jak dobrać moc źródła ciepła",
    opis: "Dlaczego większe nie znaczy lepsze i od czego zależy zapotrzebowanie domu na ciepło.",
    metaOpis: "Dlaczego większe źródło ciepła nie znaczy lepsze i od czego zależy zapotrzebowanie domu na ciepło. Szkic poradnika, bez cen i liczb producentów.",
    status: "szkic – do akceptacji",
    aktualizacja: "do uzupełnienia",
    sekcje: [
      { naglowek: "Dlaczego moc ma znaczenie", akapity: ["Źródło o zbyt małej mocy nie utrzyma komfortu w mroźne dni. Źródło o zbyt dużej mocy pracuje nierówno, częściej się włącza i wyłącza, a to zwykle oznacza wyższe koszty i szybsze zużycie.", "Dlatego dobór zaczyna się od domu, a nie od urządzenia."] },
      { naglowek: "Od czego zależy zapotrzebowanie", akapity: ["Najważniejsze są: powierzchnia i kubatura, rok budowy i stan ocieplenia, rodzaj okien i drzwi, a także lokalizacja. Znaczenie ma też to, czy ogrzewasz wodę użytkową i ile osób mieszka w domu.", "Im więcej tych informacji podasz, tym dokładniejszy będzie wynik. Gdy czegoś nie wiesz, kalkulator przyjmie założenie i pokaże je w wyniku."] },
      { naglowek: "Różne metody, jeden wniosek", akapity: ["Moc można oszacować wskaźnikowo, z rocznego zużycia paliwa albo na podstawie pełnego audytu. Każda metoda ma ograniczenia, dlatego porównujemy je ze sobą i zaznaczamy, gdy wyniki mocno się rozjeżdżają.", "Ostateczną decyzję potwierdza instalator po obejrzeniu budynku."] },
      { naglowek: "Moc źródła a moc pozostałych elementów", akapity: ["Ważne jest, by pasowały do siebie także grzejniki lub ogrzewanie podłogowe, zasobnik wody użytkowej i bufor. Schemat producenta mówi, jaki osprzęt jest wymagany dla danego urządzenia."] },
    ],
    cta: { tekst: "Sprawdź zapotrzebowanie na moc dla swojego domu", href: "/dobor" },
  },
  {
    slug: "pompa-ciepla-czy-kociol-na-pellet",
    tytul: "Pompa ciepła czy kocioł na pellet",
    opis: "Jak porównać dwa popularne wybory pod kątem komfortu, kosztów i wymagań budynku.",
    metaOpis: "Jak porównać pompę ciepła i kocioł na pellet pod kątem komfortu, kosztów i wymagań budynku. Szkic poradnika, bez cen i konkretnych liczb.",
    status: "szkic – do akceptacji",
    aktualizacja: "do uzupełnienia",
    sekcje: [
      { naglowek: "Dwa różne podejścia", akapity: ["Pompa ciepła korzysta z energii elektrycznej i ciepła z otoczenia. Kocioł na pellet spala paliwo w sposób automatyczny. Obie technologie mogą działać dobrze, ale w innych warunkach.", "Nie ma jednej odpowiedzi dla każdego domu."] },
      { naglowek: "Na co patrzeć w pierwszej kolejności", akapity: ["Stan ocieplenia i rodzaj instalacji grzewczej. Pompa ciepła lubi niskie temperatury zasilania, więc dobrze współpracuje z ogrzewaniem podłogowym i dobrze ocieplonym domem. Kocioł jest mniej wrażliwy na stan instalacji.", "Dostępność miejsca na zasobnik paliwa i jego składowanie, możliwości przyłączenia elektrycznego oraz hałas jednostki zewnętrznej to kolejne pytania."] },
      { naglowek: "Koszty: inwestycja i eksploatacja", akapity: ["Porównuj całość: zakup, montaż, osprzęt, paliwo lub prąd, przeglądy i ewentualne dotacje. Ceny energii i paliw się zmieniają, dlatego w porównywarce możesz wpisać własne założenia.", "Nie podajemy tu kwot, bo szybko tracą aktualność."] },
      { naglowek: "Komfort codziennej obsługi", akapity: ["Kocioł wymaga uzupełniania paliwa i czyszczenia. Pompa ciepła działa niemal bez udziału użytkownika. Dla jednych to kluczowy argument, dla innych drugorzędny."] },
    ],
    cta: { tekst: "Porównaj obie technologie dla swojego domu", href: "/dobor" },
  },
  {
    slug: "komin-a-nowy-kociol",
    tytul: "Komin a nowy kocioł",
    opis: "Dlaczego stan komina bywa decydujący i skąd wiadomo, czego wymaga producent kotła.",
    metaOpis: "Dlaczego stan komina bywa decydujący przy wymianie kotła i skąd wiadomo, czego wymaga producent. Szkic poradnika, bez cen i konkretnych liczb.",
    status: "szkic – do akceptacji",
    aktualizacja: "do uzupełnienia",
    sekcje: [
      { naglowek: "Nowy kocioł, stary komin", akapity: ["Nowoczesne kotły spalają paliwo skuteczniej, a spaliny są chłodniejsze i bardziej wilgotne. Stary murowany komin bez wkładu może się od tego niszczyć albo źle ciągnąć.", "Dlatego wymiana kotła często wymaga także prac przy kominie."] },
      { naglowek: "Co mówi producent", akapity: ["Wymagania wobec komina podaje dokumentacja techniczna i instrukcja montażu danego urządzenia. Dzielimy je na wymagane i zalecane. Wymagane dodajemy do zestawu, zalecane możesz zaznaczyć samodzielnie.", "Gdy brakuje danych, oznaczamy to jako „do weryfikacji” zamiast zgadywać."] },
      { naglowek: "Jak sprawdzić stan komina", akapity: ["Zrób zdjęcia wylotu i przyłącza do kotła, zanotuj, czy komin ma wkład i z jakiego materiału. Instalator lub kominiarz oceni stan i zaproponuje rozwiązanie.", "Zdjęcia możesz dosłać po wysłaniu zapytania."] },
      { naglowek: "Kiedy komin nie jest potrzebny", akapity: ["Niektóre źródła ciepła, na przykład pompy ciepła, nie wymagają komina. To jedna z rzeczy, które warto uwzględnić przy wyborze technologii."] },
    ],
    cta: { tekst: "Dobierz kocioł i sprawdź wymagania kominowe", href: "/dobor" },
  },
];

export const poradnik = (slug: string) => poradniki.find((p) => p.slug === slug);
