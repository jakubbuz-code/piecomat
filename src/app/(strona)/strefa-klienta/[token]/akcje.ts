"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { adresKlienta } from "@/lib/ip";
import { bazaDostepna } from "@/lib/db";
import { zapytanieStrefy, wyslijNowyLink, zglosUsuniecie } from "@/lib/strefa/serwer";
import { potwierdzPrzeglad, ustawPrzypomnienia, ZGODA_PRZEGLADY } from "@/lib/przeglady/serwer";
import { ZGODA_FINANSOWANIE } from "@/lib/finansowanie/serwer";
import { wersjeDoLogu } from "@/lib/zgody/serwer";
import { wystawOpinie } from "@/lib/opinie/serwer";
import { dodajDokument, odhaczPozycje, rozpocznijWniosek } from "@/lib/wnioski/serwer";
import { zlozWniosekFinansowania } from "@/lib/finansowanie/serwer";
import type { Wynik } from "@/lib/zapytania/przejscia";
import { redirect } from "next/navigation";
import { schematDostawy, type RodzajPlatnosci } from "@/lib/sprzedaz/reguly";
import { anulujPlatnoscZeStrefy, odstapOdUmowy, rozpocznijPlatnosc, zaplacTestowo } from "@/lib/sprzedaz/serwer";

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
  const wersja = (await wersjeDoLogu([ZGODA_PRZEGLADY], f))[ZGODA_PRZEGLADY];
  return zTokenem(token, (id) => ustawPrzypomnienia(id, wlacz, adres, wersja), wlacz ? "Przypomnienia o przeglądach włączone." : "Przypomnienia o przeglądach wyłączone.");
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
  const wersjaZgody = (await wersjeDoLogu([ZGODA_FINANSOWANIE], f))[ZGODA_FINANSOWANIE];
  return zTokenem(token, (id) => zlozWniosekFinansowania(id, { kwota: tekst(f, "kwota"), okres: tekst(f, "okres"), zgoda: tekst(f, "zgodaFinansowanie") === "tak", wersjaZgody }, adres),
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

// ───────── Etap 15: płatność za zatwierdzony zestaw ─────────

const RODZAJE: RodzajPlatnosci[] = ["ZALICZKA", "CALOSC", "DOPLATA"];

export async function akcjaPlatnosc(token: string, _: Stan, f: FormData): Promise<Stan> {
  if (!bazaDostepna()) return { blad: "Strefa klienta jest chwilowo niedostępna." };
  const id = await zapytanieStrefy(token);
  if (!id) return NIEWAZNY;
  const rodzaj = tekst(f, "rodzaj") as RodzajPlatnosci;
  if (!RODZAJE.includes(rodzaj)) return { blad: "Wybierz formę płatności." };
  let dostawa = null;
  if (tekst(f, "nowe") === "tak") {
    const d = schematDostawy.safeParse({
      odbiorca: tekst(f, "odbiorca"), ulica: tekst(f, "ulica"), kodPocztowy: tekst(f, "kodPocztowy"), miejscowosc: tekst(f, "miejscowosc"),
      telefon: tekst(f, "telefon"), konsument: tekst(f, "konsument") || undefined, regulamin: tekst(f, "regulamin") || undefined,
    });
    if (!d.success) return { blad: d.error.issues[0]?.message ?? "Uzupełnij dane dostawy." };
    dostawa = d.data;
  }
  const w = await rozpocznijPlatnosc(id, { rodzaj, dostawa, ip: await ip(), adresPowrotu: `/strefa-klienta/${token}/platnosc` });
  if (!w.ok) return { blad: w.blad };
  redirect(w.adres);
}

export async function akcjaZaplacTestowo(token: string, platnoscId: string, _: Stan): Promise<Stan> {
  const s = await zTokenem(token, (id) => zaplacTestowo(id, platnoscId), "Płatność testowa przyjęta.");
  if (s?.blad) return s;
  redirect(`/strefa-klienta/${token}/platnosc?oplacono=1`);
}

export async function akcjaAnulujPlatnosc(token: string, platnoscId: string, _: Stan): Promise<Stan> {
  const s = await zTokenem(token, (id) => anulujPlatnoscZeStrefy(id, platnoscId), "Płatność anulowana.");
  if (s?.blad) return s;
  redirect(`/strefa-klienta/${token}/platnosc`);
}

export async function akcjaOdstap(token: string, _: Stan, f: FormData): Promise<Stan> {
  if (tekst(f, "potwierdzam") !== "tak") return { blad: "Zaznacz potwierdzenie oświadczenia o odstąpieniu." };
  const adres = await ip();
  const s = await zTokenem(token, (id) => odstapOdUmowy(id, adres), "Przyjęliśmy oświadczenie o odstąpieniu od umowy. Potwierdzenie wyślemy na e-mail.");
  revalidatePath(`/strefa-klienta/${token}/platnosc`);
  return s;
}
