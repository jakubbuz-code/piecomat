import { marka } from "@/config/marka";
import { bezpiecznyTemat, type TrescEmaila } from "@/lib/email/szablony";

const stopka = `\n\n--\n${marka.nazwa} (${marka.domena})\n${marka.zastrzezenie}`;

/** E-mail z kartą domu: bez telefonu, bez przekazania instalatorowi. Linki bez danych osobowych (same odpowiedzi o domu). */
export function emailKartyDomu(d: { linkPdf: string; linkPowrotny: string; linkOgledzin: string; zakres: string | null; marketing: boolean }): TrescEmaila {
  return {
    szablon: "karta_domu",
    temat: bezpiecznyTemat("Karta Twojego domu – Piecomat"),
    tekst: `Dzień dobry,

w załączniku (i pod linkiem) jest karta Twojego domu${d.zakres ? ` – szacowana moc ogrzewania: ${d.zakres}` : ""}. Możesz ją pokazać domownikom albo instalatorowi.

Pobierz kartę domu (PDF):
${d.linkPdf}

Wróć do swoich odpowiedzi i trzech propozycji urządzeń:
${d.linkPowrotny}

Gdy zdecydujesz się na oględziny, dane domu będą już wpisane:
${d.linkOgledzin}
Twoje dane dostanie wtedy tylko jeden instalator z Twojego powiatu, w wybranej przez Ciebie porze.

Ten adres wykorzystaliśmy tylko do wysłania karty. Nikt do Ciebie nie zadzwoni – nie znamy Twojego numeru.${d.marketing ? " Zgodę na wiadomości marketingowe możesz wycofać w każdej chwili, odpisując na tę wiadomość." : ""}${stopka}`,
  };
}
