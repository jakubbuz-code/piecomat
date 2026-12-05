import type { NosnikPorownania } from "@/lib/silnik/wspolczynniki";
import type { KluczTechnologii } from "./obliczenia";

export interface Technologia {
  klucz: KluczTechnologii;
  nazwa: string;
  kategoria: string;
  kolor: string;
  kreska?: string;
  nosnik: NosnikPorownania;
  praktyka: { obsluga: string; miejsce: string; komin: string; gaz: string; fazy: string; grzejniki: string };
  przyszloscDotacji: string;
}

/** Opisy jakościowe technologii (sekcja 8a), bez danych liczbowych. */
export const technologie: Technologia[] = [
  {
    klucz: "pompa", nazwa: "Pompa ciepła powietrze-woda", kategoria: "pompa-ciepla-powietrze-woda", kolor: "#172033", nosnik: "prad",
    praktyka: { obsluga: "Praca automatyczna, bez dosypywania paliwa.", miejsce: "Jednostka zewnętrzna przy budynku, zasobnik i osprzęt w kotłowni.", komin: "Nie wymaga komina.", gaz: "Nie wymaga gazu.", fazy: "Zależnie od modelu, część wymaga 3 faz (sprawdź kartę produktu).", grzejniki: "Najlepiej z podłogówką lub grzejnikami niskotemperaturowymi; dla starych grzejników sprawdza się SCOP przy 55°C." },
    przyszloscDotacji: "Pompy ciepła zostają w programie także po 1.01.2027 (wg specyfikacji). Kwoty i progi: do uzupełnienia z dokumentów NFOŚiGW.",
  },
  {
    klucz: "pellet", nazwa: "Kocioł na pellet", kategoria: "kociol-pellet", kolor: "#F97316", nosnik: "pellet",
    praktyka: { obsluga: "Automatyczne podawanie paliwa, okresowe czyszczenie i odbiór popiołu.", miejsce: "Kotłownia i miejsce na skład pelletu.", komin: "Wymagany komin; wymagania (np. wkład) wg producenta, patrz karta produktu.", gaz: "Nie wymaga gazu.", fazy: "Zasilanie wg karty produktu (do weryfikacji).", grzejniki: "Pracuje z grzejnikami wysokotemperaturowymi." },
    przyszloscDotacji: "Reguły dotacji dla kotłów na biomasę: do uzupełnienia z dokumentów NFOŚiGW (m.in. lista ZUM).",
  },
  {
    klucz: "drewno", nazwa: "Kocioł zgazowujący drewno", kategoria: "kociol-zgazowujacy-drewno", kolor: "#C2410C", kreska: "6 4", nosnik: "drewno",
    praktyka: { obsluga: "Ręczny załadunek drewna, kilka razy na dobę lub rzadziej z dużym buforem.", miejsce: "Kotłownia, bufor ciepła i skład drewna.", komin: "Wymagany komin; wymagania wg producenta, patrz karta produktu.", gaz: "Nie wymaga gazu.", fazy: "Zasilanie wg karty produktu (do weryfikacji).", grzejniki: "Pracuje z grzejnikami wysokotemperaturowymi, zwykle z buforem." },
    przyszloscDotacji: "Reguły dotacji dla kotłów na biomasę: do uzupełnienia z dokumentów NFOŚiGW.",
  },
  {
    klucz: "gaz", nazwa: "Kocioł gazowy kondensacyjny", kategoria: "kociol-gazowy", kolor: "#475569", nosnik: "gaz",
    praktyka: { obsluga: "Praca automatyczna, bez obsługi paliwa.", miejsce: "Mała kotłownia lub wnęka; bez składu paliwa.", komin: "System powietrzno-spalinowy (nie klasyczny komin) wg producenta.", gaz: "Wymaga gazu sieciowego lub zbiornika.", fazy: "Zasilanie wg karty produktu (do weryfikacji).", grzejniki: "Pracuje z grzejnikami; najlepsza sprawność przy niskiej temperaturze powrotu." },
    przyszloscDotacji: "Kotły gazowe nie są wspierane w programie Czyste Powietrze (wg specyfikacji). Od 1.01.2027 niewspierane jest też ogrzewanie elektryczne inne niż pompy ciepła.",
  },
];
