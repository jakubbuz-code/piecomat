"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import type { StanAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { korektaNadzoru, wczytajFaktury } from "@/lib/portfel/serwer";
import { sprawdzStatusKsef, utworzRoboczaZDoladowania, wyslijDoKsef } from "@/lib/portfel/fakturyBaza";
import { adapterKsef } from "@/lib/portfel/ksef";
import { KLUCZ_FAKTUR, KLUCZ_PORTFELA, naGrosze, sprawdzFaktury, sprawdzPortfel, type UstawieniaFaktur, type UstawieniaPortfela } from "@/lib/portfel/ustawienia";

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}

const tekst = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const BLAD_KWOTY = "Niepoprawna kwota – wpisz np. 12,50.";

async function zapiszKonfiguracje(klucz: string, wartosc: object, kto: string) {
  const w = wartosc as Prisma.InputJsonValue;
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz }, update: { wartosc: w, zatwierdzil: kto }, create: { klucz, wartosc: w, zatwierdzil: kto } }),
    db().logAudytu.create({ data: { akcja: `konfiguracja.${klucz}`, obiekt: "Konfiguracja", obiektId: klucz, zmiany: { kto, ...wartosc } } }),
  ]);
}

export async function zapiszUstawieniaPortfela(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const cena = naGrosze(tekst(f, "cena"));
  const prog = naGrosze(tekst(f, "prog"));
  if (Number.isNaN(cena) || Number.isNaN(prog)) return { blad: BLAD_KWOTY };
  const u: UstawieniaPortfela = { wlaczony: f.get("wlaczony") === "on", cenaZapytaniaGrosze: cena, blokadaUjemnegoSalda: f.get("blokada") === "on", progNiskiegoSaldaGrosze: prog };
  const b = sprawdzPortfel(u);
  if (b) return { blad: b };
  await zapiszKonfiguracje(KLUCZ_PORTFELA, u, s.email);
  revalidatePath("/panel/portfel");
  return { ok: u.wlaczony && u.cenaZapytaniaGrosze == null ? "Zapisano. Cena za umówione spotkanie pusta – do ustalenia w umowie; firmy bez własnej ceny nie przyjmą zapytań ani nie oznaczą spotkania." : "Zapisano." };
}

export async function zapiszUstawieniaFaktur(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const vat = tekst(f, "vat");
  if (vat !== "" && !/^\d{1,3}$/.test(vat)) return { blad: "Stawka VAT: liczba całkowita (procent) albo puste pole." };
  const u: UstawieniaFaktur = {
    stawkaVatProc: vat === "" ? null : Number(vat),
    sprzedawca: { nazwa: tekst(f, "nazwa"), nip: tekst(f, "nip").replace(/[\s-]/g, ""), adres: tekst(f, "adres"), rachunek: tekst(f, "rachunek") },
  };
  const b = sprawdzFaktury(u);
  if (b) return { blad: b };
  await zapiszKonfiguracje(KLUCZ_FAKTUR, u, s.email);
  revalidatePath("/panel/portfel");
  return { ok: "Zapisano." };
}

export async function korekta(instalatorId: string, klucz: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const kwota = naGrosze(tekst(f, "kwota"), { ujemne: true });
  if (kwota == null || Number.isNaN(kwota)) return { blad: BLAD_KWOTY };
  const w = await korektaNadzoru({ instalatorId, kwotaGrosze: kwota, uzasadnienie: tekst(f, "uzasadnienie"), kto: s.email, klucz });
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/panel/portfel/${instalatorId}`);
  return { ok: w.nowy ? "Korekta zapisana." : "Ta korekta była już zapisana." };
}

export async function cenaFirmy(instalatorId: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const cena = naGrosze(tekst(f, "cena"));
  if (Number.isNaN(cena) || cena === 0) return { blad: "Cena firmy: kwota większa od zera albo puste pole (cena ogólna)." };
  const i = await db().instalator.findUnique({ where: { id: instalatorId } });
  if (!i) return { blad: "Nie znaleziono firmy." };
  await db().$transaction([
    db().instalator.update({ where: { id: instalatorId }, data: { cenaZapytaniaGrosze: cena } }),
    db().logAudytu.create({ data: { akcja: "portfel.cena_firmy", obiekt: "Instalator", obiektId: instalatorId, zmiany: { kto: s.email, przed: i.cenaZapytaniaGrosze, po: cena } } }),
  ]);
  revalidatePath(`/panel/portfel/${instalatorId}`);
  return { ok: "Zapisano cenę firmy." };
}

export async function fakturaRobocza(platnoscId: string, instalatorId: string, _: StanAkcji): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await utworzRoboczaZDoladowania(db(), platnoscId, await wczytajFaktury(), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/panel/portfel/${instalatorId}`);
  revalidatePath("/panel/portfel/faktury");
  return { ok: "Utworzono fakturę roboczą." };
}

export async function wyslijFakture(id: string, _: StanAkcji): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await wyslijDoKsef(db(), id, await wczytajFaktury(), adapterKsef(), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/portfel/faktury");
  return { ok: "Wysłano do KSeF (atrapa)." };
}

export async function statusFaktury(id: string, _: StanAkcji): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await sprawdzStatusKsef(db(), id, adapterKsef(), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/portfel/faktury");
  return { ok: w.status === "PRZYJETA" ? "Przyjęta w KSeF." : w.status === "ODRZUCONA" ? "Odrzucona przez KSeF." : "W przetwarzaniu." };
}
