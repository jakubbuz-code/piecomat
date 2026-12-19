"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { losowySekret, nowyKluczApi, odszyfruj, zaszyfruj } from "@/lib/sekrety";
import { rozwiazAdresWebhooka, sprawdzUrlWebhooka } from "@/lib/leady/bezpiecznyUrl";
import { kanalWebhook } from "@/lib/leady/kanaly";
import type { LeadV1 } from "@/lib/leady/typy";

export interface StanIntegracji { ok?: string; blad?: string; sekretJednorazowo?: string; kluczJednorazowo?: string }

async function instalatorZSesji() {
  const s = await wymagajRoli("instalator", "admin");
  return { s, id: s.instalatorId ?? "i1" };
}

export async function zapiszWebhook(_: StanIntegracji | undefined, f: FormData): Promise<StanIntegracji> {
  const { s, id } = await instalatorZSesji();
  const url = String(f.get("url") ?? "").trim();
  const blad = await sprawdzUrlWebhooka(url);
  if (blad) return { blad };
  const obecne = await db().polaczenieCrm.findFirst({ where: { instalatorId: id, rodzaj: "webhook" } });
  const nowySekret = !obecne?.sekret || f.get("nowySekret") === "tak" ? losowySekret() : null;
  const dane = { konfiguracja: { url }, aktywne: true, ...(nowySekret ? { sekret: zaszyfruj(nowySekret) } : {}) };
  if (obecne) await db().polaczenieCrm.update({ where: { id: obecne.id }, data: dane });
  else await db().polaczenieCrm.create({ data: { instalatorId: id, rodzaj: "webhook", ...dane } });
  await db().logAudytu.create({ data: { akcja: "integracja.webhook.zapis", obiekt: "Instalator", obiektId: id, zmiany: { kto: s.email, url, nowySekret: !!nowySekret } } });
  revalidatePath("/instalator/integracje");
  return { ok: "Zapisano adres webhooka.", sekretJednorazowo: nowySekret ?? undefined };
}

export async function testujWebhook(_: StanIntegracji | undefined): Promise<StanIntegracji> {
  const { s, id } = await instalatorZSesji();
  const pol = await db().polaczenieCrm.findFirst({ where: { instalatorId: id, rodzaj: "webhook" } });
  const url = (pol?.konfiguracja as { url?: string } | null)?.url;
  if (!pol?.sekret || !url) return { blad: "Najpierw zapisz adres webhooka." };
  const blad = await sprawdzUrlWebhooka(url);
  if (blad) return { blad };
  const lead: LeadV1 = {
    wersja: 1, numer: "PCM-TEST-00000", utworzono: new Date().toISOString(), klient: { imie: "Test", telefon: "+48000000000", email: null },
    lokalizacja: { kodPocztowy: "00-000", wojewodztwo: null, powiat: null, gmina: null }, dom: {}, wynikDoboru: null, zestaw: null, bom: null,
    wycena: null, termin: null, zgody: [], zrodlo: { test: "tak" },
  };
  const w = await kanalWebhook({ url, sekret: odszyfruj(pol.sekret), rozwiazAdres: rozwiazAdresWebhooka, test: true }).wyslij(lead, { kluczIdempotencji: `PCM-TEST-00000:webhook:${id}:${Date.now()}`, cel: id });
  await db().logAudytu.create({ data: { akcja: "integracja.webhook.test", obiekt: "Instalator", obiektId: id, zmiany: { kto: s.email, ok: w.ok, odpowiedz: w.odpowiedz.slice(0, 200), czasMs: w.czasMs } } });
  return w.ok ? { ok: `Połączenie działa: ${w.odpowiedz}, ${w.czasMs} ms.` } : { blad: `Test nieudany: ${w.odpowiedz} (${w.czasMs} ms).` };
}

export async function utworzKluczApi(_: StanIntegracji | undefined): Promise<StanIntegracji> {
  const { s, id } = await instalatorZSesji();
  const k = nowyKluczApi();
  await db().kluczApi.create({ data: { instalatorId: id, prefiks: k.prefiks, skrot: k.skrot, nazwa: `utworzył ${s.email}` } });
  await db().logAudytu.create({ data: { akcja: "integracja.klucz.utworzenie", obiekt: "Instalator", obiektId: id, zmiany: { kto: s.email, prefiks: k.prefiks } } });
  revalidatePath("/instalator/integracje");
  return { ok: "Utworzono klucz API. Skopiuj go teraz – nie pokażemy go ponownie.", kluczJednorazowo: k.jawny };
}

export async function uniewaznijKlucz(kluczId: string) {
  const { s, id } = await instalatorZSesji();
  await db().kluczApi.updateMany({ where: { id: kluczId, instalatorId: id, uniewazniony: null }, data: { uniewazniony: new Date() } });
  await db().logAudytu.create({ data: { akcja: "integracja.klucz.uniewaznienie", obiekt: "Instalator", obiektId: id, zmiany: { kto: s.email, kluczId } } });
  revalidatePath("/instalator/integracje");
}
