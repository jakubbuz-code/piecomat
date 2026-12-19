"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { adresKlienta, limitDlaIp } from "@/lib/ip";
import { wyslijEmail } from "@/lib/email/serwer";
import { bezpiecznyTemat } from "@/lib/email/szablony";
import { przygotujPlik } from "@/lib/pliki/serwer";
import { usunZDysku, zapiszNaDysku } from "@/lib/pliki/katalog";
import { LIMIT_ZDJECIA, TYPY_ZDJEC } from "@/lib/pliki/sygnatury";
import { listaKontrolna, liczbaZPola, POZYCJE_ZAKRESU, RODZAJE_URZADZEN, type DaneOferty, type PunktListy, type RodzajUrzadzenia } from "@/lib/sprawdzOferty/lista";
import { produktyDoSprawdzenia } from "@/lib/sprawdzOferty/serwer";
import { normalizujTelefon } from "@/lib/leady/przyjmij";
import { ZGODA_SPRAWDZENIA } from "./tresci";

export interface StanSprawdzenia { dane?: DaneOferty; lista?: PunktListy[]; blad?: string }
export interface StanProsby { ok?: boolean; numer?: string; blad?: string; bledy?: Record<string, string>; komunikat?: string }

const tekst = (f: FormData, k: string, maks: number) => (typeof f.get(k) === "string" ? (f.get(k) as string).trim().slice(0, maks) : "");

function daneZFormularza(f: FormData): DaneOferty {
  const rodzaj = tekst(f, "rodzaj", 30);
  const od = liczbaZPola(f.get("mocOd"), 100), doo = liczbaZPola(f.get("mocDo"), 100);
  return {
    rodzaj: (RODZAJE_URZADZEN.some((r) => r.id === rodzaj) ? rodzaj : "inne") as RodzajUrzadzenia,
    model: tekst(f, "model", 120),
    mocKw: liczbaZPola(f.get("moc"), 100),
    opis: tekst(f, "opis", 4000),
    cenaBrutto: liczbaZPola(f.get("cena"), 5_000_000),
    zakres: f.getAll("zakres").filter((v): v is string => typeof v === "string" && POZYCJE_ZAKRESU.some((p) => p.id === v)),
    mocZDoboru: od != null && doo != null && od <= doo ? [od, doo] : null,
  };
}

/** Krok 1: automatyczna lista kontrolna. Nic nie zapisujemy. */
export async function sprawdzOferte(_: StanSprawdzenia | undefined, f: FormData): Promise<StanSprawdzenia> {
  const dane = daneZFormularza(f);
  if (!dane.model && dane.mocKw == null && dane.cenaBrutto == null && !dane.opis) return { blad: "Wpisz przynajmniej model, moc, cenę albo opis oferty." };
  return { dane, lista: listaKontrolna(dane, await produktyDoSprawdzenia()) };
}

const schemat = z.object({
  imie: z.string().min(2, "Podaj imię.").max(60),
  email: z.email("Podaj poprawny adres e-mail.").max(120),
  telefon: z.string().regex(/^(\d{9})?$/, "Numer telefonu: 9 cyfr (albo zostaw puste)."),
  kodPocztowy: z.string().regex(/^(\d{2}-\d{3})?$/, "Kod pocztowy w formacie 00-000 (albo zostaw puste)."),
});
const LIMIT_Z_IP_NA_GODZ = 5;
const LIMIT_BEZ_IP_NA_GODZ = 20;

const numerProsby = (teraz: Date) => `SO-${teraz.toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`;

/** Krok 2: prośba o ręczną weryfikację – zapis (ProsbaSprawdzeniaOferty), opcjonalny plik oferty, e-maile. */
export async function poprosOWeryfikacje(_: StanProsby | undefined, f: FormData): Promise<StanProsby> {
  if (tekst(f, "strona", 200) !== "") return { ok: true, komunikat: "Dziękujemy." }; // pułapka na roboty
  const dane = daneZFormularza(f);
  const w = schemat.safeParse({ imie: tekst(f, "imie", 60), email: tekst(f, "email", 120).toLowerCase(), telefon: normalizujTelefon(tekst(f, "telefon", 20)), kodPocztowy: tekst(f, "kodPocztowy", 6) });
  const bledy: Record<string, string> = {};
  if (!w.success) for (const i of w.error.issues) bledy[String(i.path[0])] ??= i.message;
  if (f.get("zgoda") !== "tak") bledy.zgoda = "Zgoda jest potrzebna, żebyśmy mogli sprawdzić ofertę i odpisać.";
  if (Object.keys(bledy).length || !w.success) return { blad: "Popraw zaznaczone pola.", bledy };
  if (!bazaDostepna()) return { ok: true, komunikat: "Wersja pokazowa: prośba nie została zapisana ani wysłana." };

  const ip = adresKlienta(await headers());
  const lim = limitDlaIp(ip, { naIp: LIMIT_Z_IP_NA_GODZ, globalnyBezIp: LIMIT_BEZ_IP_NA_GODZ });
  const godzine = new Date(Date.now() - 3600_000);
  if ((await db().prosbaSprawdzeniaOferty.count({ where: { ip: ip ?? null, utworzono: { gte: godzine } } })) >= lim.limit) {
    return { blad: "Za dużo zgłoszeń z tego adresu. Spróbuj za godzinę." };
  }

  // Plik oferty (opcjonalny): typ z sygnatury, limit rozmiaru – ten sam mechanizm co zdjęcia do zapytań.
  let plik: { klucz: string; nazwa: string; typ: string; rozmiar: number; sha256: string } | null = null;
  const surowy = f.get("plik");
  if (surowy instanceof File && surowy.size > 0) {
    const p = await przygotujPlik(surowy, { dozwolone: TYPY_ZDJEC, maksBajtow: LIMIT_ZDJECIA });
    if (!p.ok) return { blad: p.blad, bledy: { plik: p.blad } };
    const klucz = await zapiszNaDysku(p.plik.bajty);
    plik = { klucz, nazwa: p.plik.nazwa, typ: p.plik.typ, rozmiar: p.plik.bajty.length, sha256: createHash("sha256").update(p.plik.bajty).digest("hex") };
  }

  const teraz = new Date();
  const lista = listaKontrolna(dane, await produktyDoSprawdzenia());
  let numer: string;
  try {
    const r = await db().prosbaSprawdzeniaOferty.create({
      data: {
        numer: numerProsby(teraz), imie: w.data.imie, email: w.data.email, telefon: w.data.telefon || null, kodPocztowy: w.data.kodPocztowy || null,
        daneOferty: { ...dane }, listaKontrolna: lista.map((p) => ({ ...p })), zgodaTresc: ZGODA_SPRAWDZENIA, ip,
        plikKlucz: plik?.klucz ?? null, plikNazwa: plik?.nazwa ?? null, plikTyp: plik?.typ ?? null, plikRozmiar: plik?.rozmiar ?? null, plikSha256: plik?.sha256 ?? null,
      },
    });
    numer = r.numer;
  } catch (e) {
    if (plik) await usunZDysku(plik.klucz);
    console.error("Sprawdź ofertę: błąd zapisu prośby", e);
    return { blad: "Nie udało się zapisać prośby. Spróbuj ponownie za chwilę." };
  }

  // Potwierdzenie dla klienta i powiadomienie dla nadzoru (atrapa e-mail → skrzynka nadawcza w /panel/emaile).
  const uwagi = lista.filter((p) => p.status !== "ok" && p.status !== "info").length;
  await wyslijEmail({
    szablon: "sprawdzenie_oferty_potwierdzenie", do: w.data.email,
    temat: bezpiecznyTemat(`Mamy Twoją ofertę do sprawdzenia (${numer})`),
    tekst: `Dzień dobry ${w.data.imie},\n\ndziękujemy – Twoja prośba o sprawdzenie oferty ma numer ${numer}.\nOdpiszemy e-mailem z listą pytań do instalatora. To nie jest ekspertyza ani ocena firmy – pomagamy porównać zakres oferty z dokumentacją producenta.\n\nDecyzję o dotacji podejmuje wojewódzki fundusz.`,
  }).catch(() => null);
  if (process.env.EMAIL_AWARYJNY) {
    await wyslijEmail({
      szablon: "sprawdzenie_oferty_nowa", do: process.env.EMAIL_AWARYJNY,
      temat: bezpiecznyTemat(`Nowa prośba o sprawdzenie oferty ${numer}`),
      tekst: `Numer: ${numer}\nRodzaj: ${dane.rodzaj}\nModel: ${dane.model || "—"}\nMoc: ${dane.mocKw ?? "—"} kW\nCena: ${dane.cenaBrutto ?? "—"} zł\nPunkty do wyjaśnienia: ${uwagi}\nPlik: ${plik ? `${plik.nazwa} (${plik.typ})` : "brak"}\n\nDane kontaktowe i pełna lista – w bazie (ProsbaSprawdzeniaOferty).`,
    }).catch(() => null);
  }
  return { ok: true, numer, komunikat: `Dziękujemy. Prośba ma numer ${numer}. Odpiszemy e-mailem.` };
}
