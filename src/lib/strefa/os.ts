import type { StatusZapytania } from "@/generated/prisma/enums";

/**
 * Oś statusu widoczna dla klienta. Klient nie widzi przekazań między instalatorami (15a):
 * odrzucenie, wygaśnięcie i kolejka ręczna wyglądają jak „szukamy instalatora”.
 */
export const ETAPY_KLIENTA = ["Zapytanie przyjęte", "Instalator przyjął", "Kontakt i oględziny", "Oferta", "Montaż", "Montaż zakończony"] as const;

export function etapKlienta(s: StatusZapytania): { indeks: number; opis: string; zamkniete: boolean } {
  switch (s) {
    case "OCZEKUJE_NA_SMS": return { indeks: 0, opis: "Czeka na potwierdzenie kodem SMS", zamkniete: false };
    case "NOWE": case "DO_RECZNEGO_PRZYDZIALU": case "PRZYDZIELONE": case "ODRZUCONE": case "WYGASLE":
      return { indeks: 0, opis: "Szukamy instalatora z Twojego regionu", zamkniete: false };
    case "PRZYJETE": return { indeks: 1, opis: "Instalator przyjął zapytanie i skontaktuje się z Tobą", zamkniete: false };
    case "KONTAKT": return { indeks: 2, opis: "Instalator jest w kontakcie z Tobą", zamkniete: false };
    case "OGLEDZINY": return { indeks: 2, opis: "Oględziny", zamkniete: false };
    case "OFERTA": return { indeks: 3, opis: "Instalator wysłał ofertę", zamkniete: false };
    case "MONTAZ": return { indeks: 4, opis: "Montaż w toku", zamkniete: false };
    case "MONTAZ_ZAKONCZONY": case "WYGRANA": return { indeks: 5, opis: "Montaż zakończony", zamkniete: false };
    case "PRZEGRANA": return { indeks: 3, opis: "Zapytanie zamknięte bez realizacji", zamkniete: true };
  }
}

/** Instalatora (nazwa i kontakt firmy) klient widzi dopiero po przyjęciu zapytania. */
export const instalatorWidoczny = (s: StatusZapytania) => etapKlienta(s).indeks >= 1 || s === "PRZEGRANA";
