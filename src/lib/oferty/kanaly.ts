import { podpisz } from "@/lib/leady/podpis";

/**
 * Przekazanie zapytania partnerowi oferty dodatkowej (15f). Kanały jak w sekcji 12: e-mail albo webhook.
 * Webhook partnera działa wyłącznie jako atrapa (podpisana treść jest przygotowywana, ale nigdzie nie wysyłana),
 * dopóki właściciel nie zawrze umowy z partnerem i nie włączymy wysyłki. E-mail idzie przez skrzynkę nadawczą (też atrapa).
 */

export interface DaneDlaPartnera {
  wersja: 1;
  oferta: string;
  klient: { imie: string; telefon: string; email: string | null; kodPocztowy: string | null };
  kontekst: { kategoriaDoboru: string | null; wojewodztwo: string | null };
  zgoda: { wersja: number; kiedy: string };
}

export interface WynikPrzekazania { status: "ATRAPA" | "DOSTARCZONE" | "BLAD"; odpowiedz: string }

export interface KanalPartnera {
  przekaz(d: DaneDlaPartnera, cel: { adres: string | null; sekret: string | null }): Promise<WynikPrzekazania>;
}

export const atrapaWebhookaPartnera: KanalPartnera = {
  przekaz: async (d, cel) => {
    const body = JSON.stringify(d);
    const podpis = cel.sekret ? podpisz(cel.sekret, body).split(",")[0] : "bez podpisu";
    return { status: "ATRAPA", odpowiedz: `nie wysłano – webhook partnera w trybie atrapy (${body.length} B, ${podpis})` };
  },
};

/** Treść e-maila do partnera – dane klienta tylko te, na które klient wyraził zgodę. */
export function trescDlaPartnera(d: DaneDlaPartnera): { temat: string; tekst: string } {
  return {
    temat: `Piecomat: zapytanie o ofertę „${d.oferta}”`,
    tekst: [
      `Klient prosi o ofertę: ${d.oferta}.`,
      `Imię: ${d.klient.imie}`, `Telefon: +48${d.klient.telefon}`, `E-mail: ${d.klient.email ?? "nie podano"}`, `Kod pocztowy: ${d.klient.kodPocztowy ?? "nie podano"}`,
      `Kontekst: ${d.kontekst.kategoriaDoboru ?? "—"}, woj. ${d.kontekst.wojewodztwo ?? "—"}`,
      `Zgoda klienta na przekazanie danych: wersja ${d.zgoda.wersja}, ${d.zgoda.kiedy}.`,
    ].join("\n"),
  };
}
