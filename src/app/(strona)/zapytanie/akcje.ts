"use server";

import { adresKlienta, limitDlaIp } from "@/lib/ip";
import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { bazaDostepna } from "@/lib/db";
import { przyjmijZapytanie } from "@/lib/leady/przyjmij";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { dobierz } from "@/lib/dobor";
import { daneZParametrow } from "@/lib/parametry";
import { db } from "@/lib/db";
import { ocenRyzyko } from "@/lib/antyspam/ryzyko";
import { wyslijKodSms } from "@/lib/antyspam/sms";
import { normalizujTelefon } from "@/lib/leady/przyjmij";
import { wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { potwierdzKlientowi } from "@/lib/zapytania/potwierdzenie";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";
import { dolaczPorownanie } from "@/lib/porownanie/zalacznik";
import { wersjeDoLogu } from "@/lib/zgody/serwer";
import { ZGODY_ZAPYTANIA } from "./zgody";
import { migawkaZParametrow } from "@/lib/zapytania/migawkaSerwer";
import { atrybucjaZFormularza } from "@/lib/analityka/atrybucja";
import { TYPY_ZAPYTANIA } from "@/lib/leady/typy";

/** Limit zapytań na godzinę (AUD-029): z jednego IP i łącznie bez rozpoznanego IP. */
const LIMIT_Z_IP_NA_GODZ = 5;
const LIMIT_BEZ_IP_NA_GODZ = 50;

export interface StanZapytania {
  bledy?: Partial<Record<"imie" | "telefon" | "email" | "kod" | "termin" | "zgodaTelefon" | "zgodaInstalatorzy", string>>;
  wartosci?: Record<string, string>;
}

const telefon = z.string().transform((v) => v.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "")).refine((v) => /^[1-9]\d{8}$/.test(v), "Podaj polski numer telefonu (9 cyfr, opcjonalnie z +48).");

const schemat = z.object({
  imie: z.string().trim().min(2, "Podaj imię.").max(80),
  telefon,
  email: z.string().trim().max(120).refine((v) => v === "" || z.email().safeParse(v).success, "Adres e-mail wygląda na niepoprawny."),
  kod: z.string().trim().regex(/^\d{2}-\d{3}$/, "Kod w formacie 00-000."),
  termin: z.enum(["pilne", "w_sezonie", "do_3_miesiecy", "do_6_miesiecy", "nie_wiem"], { error: "Wybierz termin." }),
  zgodaTelefon: z.literal("tak", { error: "Zgoda na kontakt telefoniczny jest wymagana, aby wysłać zapytanie." }),
  zgodaInstalatorzy: z.literal("tak", { error: "Zgoda na przekazanie zapytania instalatorom jest wymagana." }),
  // Kontrakt dla innych formularzy (np. /sprawdz-oferte): pole „typ”, opcjonalny opis i kwota posiadanej oferty.
  typ: z.enum(TYPY_ZAPYTANIA).catch("wycena"),
  wiadomosc: z.string().trim().max(1000).transform((v) => v || null).catch(null),
  kwotaOferty: z.string().trim().transform((v) => (v ? Number(v.replace(/\s/g, "").replace(",", ".")) : null))
    .pipe(z.number().int().positive().max(10_000_000).nullable()).catch(null),
});

const tekst = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

export async function wyslijZapytanie(_: StanZapytania | undefined, f: FormData): Promise<StanZapytania | undefined> {
  // Honeypot: boty wypełniają ukryte pole. Udajemy sukces, nic nie zapisujemy.
  if (tekst(f, "strona") !== "") redirect(`/zapytanie/dziekujemy?numer=PCM-DEMO-${randomInt(1000, 10000)}`);

  const wartosci: Record<string, string> = { imie: tekst(f, "imie"), telefon: tekst(f, "telefon"), email: tekst(f, "email"), kod: tekst(f, "kod"), termin: tekst(f, "termin") };
  const wynik = schemat.safeParse({ ...wartosci, zgodaTelefon: tekst(f, "zgodaTelefon"), zgodaInstalatorzy: tekst(f, "zgodaInstalatorzy"), typ: tekst(f, "typ"), wiadomosc: tekst(f, "wiadomosc"), kwotaOferty: tekst(f, "kwota_oferty") });
  if (!wynik.success) {
    const bledy: NonNullable<StanZapytania["bledy"]> = {};
    for (const i of wynik.error.issues) {
      const k = String(i.path[0]) as keyof NonNullable<StanZapytania["bledy"]>;
      bledy[k] ??= i.message;
    }
    return { bledy, wartosci };
  }
  if (!bazaDostepna()) redirect(`/zapytanie/dziekujemy?numer=PCM-DEMO-${randomInt(1000, 10000)}`);

  const parametry = Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const h = await headers();
  const ip = adresKlienta(h);
  const zIpOstatniaGodz = await db().zapytanie.count({ where: { ip: ip ?? null, utworzono: { gte: new Date(Date.now() - 3600_000) } } });
  if (zIpOstatniaGodz >= limitDlaIp(ip, { naIp: LIMIT_Z_IP_NA_GODZ, globalnyBezIp: LIMIT_BEZ_IP_NA_GODZ }).limit) {
    return { bledy: { telefon: "Za dużo zapytań z tego połączenia w ostatniej godzinie. Spróbuj ponownie później." }, wartosci };
  }
  const lok = await lokalizacja(wynik.data.kod);
  const daneDomu = daneZParametrow(parametry);
  // Migawka wartości leada (AUD-025): moc, zestaw, BOM, wycena, dotacja – to, co klient widział w wyniku.
  const migawka = await migawkaZParametrow({ ...parametry, kod: wynik.data.kod });
  const wynikDoboru = migawka.wynikDoboru ?? (daneDomu.metraz || daneDomu.rokBudowy !== "nie_wiem" ? dobierz(daneDomu, await wspolczynnikiDoboru()) as unknown as Record<string, unknown> : null);
  const { przebieg, atrybucja } = atrybucjaZFormularza(tekst(f, "przebieg"), tekst(f, "atrybucja"));
  const zrodlo = Object.fromEntries(Object.entries(parametry).filter(([k]) => k.startsWith("utm_") || k === "gclid" || k === "zrodlo"));
  // Wersja treści widzianej przez klienta (pole ukryte), sprawdzona z bazą (sekcja 17: log zgód z wersją treści).
  const wersje = await wersjeDoLogu([...ZGODY_ZAPYTANIA], f);
  const zgody = [
    { rodzaj: "kontakt_telefoniczny", udzielona: true, wersjaTresci: wersje.kontakt_telefoniczny },
    { rodzaj: "przekazanie_instalatorom", udzielona: true, wersjaTresci: wersje.przekazanie_instalatorom },
    { rodzaj: "marketing_email", udzielona: tekst(f, "zgodaMarketing") === "tak", wersjaTresci: wersje.marketing_email },
    { rodzaj: "przypomnienia_przeglady", udzielona: tekst(f, "zgodaPrzeglady") === "tak", wersjaTresci: wersje.przypomnienia_przeglady },
  ];
  const t0 = Number(tekst(f, "t0"));
  const ryzyko = ocenRyzyko({
    telefon: normalizujTelefon(wynik.data.telefon), imie: wynik.data.imie, email: wynik.data.email || null,
    czasWypelnieniaS: Number.isFinite(t0) && t0 > 0 ? (Date.now() - t0) / 1000 : null,
    zgloszenZIpOstatniaGodz: ip ? zIpOstatniaGodz : 0,
  });
  const w = await przyjmijZapytanie(
    {
      imie: wynik.data.imie, telefon: wynik.data.telefon, email: wynik.data.email || null, kodPocztowy: wynik.data.kod,
      wojewodztwo: lok?.wojewodztwo ?? null, powiat: lok?.powiat ?? null, gmina: lok?.gmina ?? null,
      kategoria: migawka.kategoria ?? (parametry.kat || null), produktSlug: migawka.produktSlug ?? (parametry.produkt || null), wersja: parametry.wersja || null, termin: wynik.data.termin,
      daneDomu: { ...daneDomu, ...(parametry.komin ? { komin: parametry.komin.slice(0, 20) } : {}) }, wynikDoboru,
      bom: migawka.bom, wycena: migawka.wycena, dotacja: migawka.dotacja, mocKw: migawka.mocKw, zrodlo, zgody,
      ip, ryzyko, typZapytania: wynik.data.typ, wiadomosc: wynik.data.wiadomosc, kwotaOfertyBrutto: wynik.data.kwotaOferty,
      przebiegLejka: przebieg, atrybucja,
    },
    zaleznosciProdukcyjne(),
    { wstrzymajDoSms: ryzyko.decyzja !== "przyjmij" },
  );
  // Porównanie źródeł ciepła (8a) jako PDF w plikach zapytania – gdy klient przyszedł z porównania.
  if (w.rodzaj !== "duplikat" && parametry.porownanie === "1") await dolaczPorownanie(w.zapytanie.id, parametry);
  if (w.rodzaj === "oczekuje_na_sms") {
    await wyslijKodSms(w.zapytanie.id, w.zapytanie.telefon);
    redirect(`/zapytanie/potwierdz?numer=${w.zapytanie.numer}`);
  }
  // Duplikat: bez linku do zdjęć (numer telefonu nie dowodzi, że to ta sama osoba).
  if (w.rodzaj === "duplikat") redirect(`/zapytanie/dziekujemy?numer=${w.numer}&duplikat=1`);
  await zapiszZdarzenie("ZAPYTANIE", { kategoria: parametry.kat || null, wojewodztwo: lok?.wojewodztwo ?? null, przebieg, kanal: atrybucja?.kanal ?? null });
  const t = await potwierdzKlientowi(w.zapytanie);
  redirect(`/zapytanie/dziekujemy?numer=${w.zapytanie.numer}&t=${t}`);
}
