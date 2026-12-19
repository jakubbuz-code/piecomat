/**
 * Źródła zewnętrzne cytowane w treściach Piecomatu (FAQ, poradniki, asystent).
 * Zasada „Nie zgadujemy”: każda liczba, kwota i zasada programu ma tu link do oficjalnej strony i datę sprawdzenia.
 * Daty w formacie RRRR-MM-DD. Po zmianie programu – sprawdzić ponownie i podbić datę.
 */
export interface Zrodlo {
  nazwa: string;
  url: string;
  /** Data, w której sprawdziliśmy treść pod tym adresem. */
  sprawdzono: string;
}

/** Dzień ostatniego przeglądu źródeł programu Czyste Powietrze. */
export const SPRAWDZONO_CP = "2026-12-12";

export const ZRODLA = {
  cpNaCoIIle: { nazwa: "Czyste Powietrze – Na co i ile? (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl/wez-dofinansowanie/na-co-i-ile", sprawdzono: SPRAWDZONO_CP },
  cpDlaKogo: { nazwa: "Czyste Powietrze – Dla kogo? (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl/wez-dofinansowanie/dla-kogo", sprawdzono: SPRAWDZONO_CP },
  cpZlozWniosek: { nazwa: "Czyste Powietrze – Jak złożyć wniosek (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl/wez-dofinansowanie/zloz-wniosek", sprawdzono: SPRAWDZONO_CP },
  cpKroki: { nazwa: "Czyste Powietrze – Instrukcja krok po kroku (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl/wez-dofinansowanie/instrukcja-krok-po-kroku", sprawdzono: SPRAWDZONO_CP },
  cpDokumenty: { nazwa: "Czyste Powietrze – Dokumenty obowiązujące (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl/wez-dofinansowanie/dokumenty-programowe/dokumenty-obowiazujace", sprawdzono: SPRAWDZONO_CP },
  cpWfos: { nazwa: "Czyste Powietrze – lista wojewódzkich funduszy (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl/partnerzy/wfosigw", sprawdzono: SPRAWDZONO_CP },
  cpGlowna: { nazwa: "Strona programu Czyste Powietrze (czystepowietrze.gov.pl)", url: "https://czystepowietrze.gov.pl", sprawdzono: SPRAWDZONO_CP },
  nfosZmiany2026: { nazwa: "NFOŚiGW: zmiany w programie Czyste Powietrze (gov.pl, 14.07.2026)", url: "https://www.gov.pl/web/nfosigw/zmiany-w-programie-czyste-powietrze-tematem-spotkan-z-samorzadami-i-wykonawcami", sprawdzono: SPRAWDZONO_CP },
  listaZum: { nazwa: "Lista ZUM – zielone urządzenia i materiały (IOŚ-PIB)", url: "https://lista-zum.ios.edu.pl/", sprawdzono: SPRAWDZONO_CP },
} satisfies Record<string, Zrodlo>;

/** Data do wyświetlenia: „12.12.2026”. */
export function dataPolska(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d;
}
