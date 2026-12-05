"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { adresKlienta } from "@/lib/ip";
import { bazaDostepna } from "@/lib/db";
import { zapytanieStrefy, wyslijNowyLink, zglosUsuniecie } from "@/lib/strefa/serwer";
import { potwierdzPrzeglad, ustawPrzypomnienia } from "@/lib/przeglady/serwer";
import { wystawOpinie } from "@/lib/opinie/serwer";
import { dodajDokument, odhaczPozycje, rozpocznijWniosek } from "@/lib/wnioski/serwer";
import { zlozWniosekFinansowania } from "@/lib/finansowanie/serwer";
import type { Wynik } from "@/lib/zapytania/przejscia";

/**
 * Akcje strefy klienta. Każda akcja sprawdza token od nowa (podpis, termin ważności, dane nieusunięte) –
 * token jest jedynym uprawnieniem klienta i dotyczy tylko jednego zapytania.
 */
export type Stan = { ok?: string; blad?: string } | undefined;
const NIEWAZNY: Stan = { blad: "Link do strefy klienta jest nieważny lub wygasł. Poproś o nowy link." };

async function zTokenem(token: string, dzialanie: (zapytanieId: string) => Promise<Wynik>, sukces: string): Promise<Stan> {
  if (!bazaDostepna()) return { blad: "Strefa klienta jest chwilowo niedostępna." };
  const id = await zapytanieStrefy(token);
  if (!id) return NIEWAZNY;
  const w = await dzialanie(id);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/strefa-klienta/${token}`);
  return { ok: sukces };
}

const tekst = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const ip = async () => adresKlienta(await headers());

export async function akcjaPotwierdzPrzeglad(token: string, _: Stan): Promise<Stan> {
  return zTokenem(token, potwierdzPrzeglad, "Dziękujemy. Przekazaliśmy prośbę instalatorowi – skontaktuje się, żeby umówić termin.");
}

export async function akcjaPrzypomnienia(token: string, _: Stan, f: FormData): Promise<Stan> {
  const wlacz = tekst(f, "wlacz") === "tak";
  const adres = await ip();
  return zTokenem(token, (id) => ustawPrzypomnienia(id, wlacz, adres), wlacz ? "Przypomnienia o przeglądach włączone." : "Przypomnienia o przeglądach wyłączone.");
}

export async function akcjaOpinia(token: string, _: Stan, f: FormData): Promise<Stan> {
  return zTokenem(token, (id) => wystawOpinie(id, { ocena: tekst(f, "ocena"), komentarz: tekst(f, "komentarz") }), "Dziękujemy za opinię. Po sprawdzeniu przez nasz zespół może zostać opublikowana zgodnie z zasadami publikacji.");
}

export async function akcjaRozpocznijWniosek(token: string, _: Stan): Promise<Stan> {
  return zTokenem(token, (id) => rozpocznijWniosek(id, { rodzaj: "klient" }), "Utworzyliśmy listę do wniosku.");
}

export async function akcjaDokument(token: string, _: Stan, f: FormData): Promise<Stan> {
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Wybierz plik." };
  return zTokenem(token, (id) => dodajDokument(id, tekst(f, "klucz"), plik, { rodzaj: "klient" }), "Dodano dokument. Instalator go sprawdzi.");
}

export async function akcjaOdhacz(token: string, _: Stan, f: FormData): Promise<Stan> {
  const gotowe = tekst(f, "gotowe") === "tak";
  return zTokenem(token, (id) => odhaczPozycje(id, tekst(f, "klucz"), gotowe, { rodzaj: "klient" }), gotowe ? "Oznaczono jako gotowe." : "Cofnięto oznaczenie.");
}

export async function akcjaFinansowanie(token: string, _: Stan, f: FormData): Promise<Stan> {
  const adres = await ip();
  return zTokenem(token, (id) => zlozWniosekFinansowania(id, { kwota: tekst(f, "kwota"), okres: tekst(f, "okres"), zgoda: tekst(f, "zgodaFinansowanie") === "tak" }, adres),
    "Przekazaliśmy wniosek partnerowi finansowemu. Decyzję kredytową podejmuje partner.");
}

export async function akcjaUsunDane(token: string, _: Stan): Promise<Stan> {
  return zTokenem(token, async (id) => { await zglosUsuniecie(id); return { ok: true }; },
    "Przyjęliśmy żądanie usunięcia danych. Zrealizujemy je bez zbędnej zwłoki i potwierdzimy e-mailem (o ile go podano).");
}

/** Prośba o nowy link (wygasły token). Ta sama odpowiedź niezależnie od tego, czy dane pasują. */
export async function akcjaNowyLink(_: Stan, f: FormData): Promise<Stan> {
  if (bazaDostepna()) await wyslijNowyLink(tekst(f, "numer"), tekst(f, "email"), await ip());
  return { ok: "Jeśli numer zapytania i e-mail się zgadzają, wysłaliśmy nowy link na ten adres." };
}
