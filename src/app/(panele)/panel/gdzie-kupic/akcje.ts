"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { linkPartnerski } from "@/lib/gdzieKupic/feed";
import { pobierzFeedZAdresu, zapiszFeed } from "@/lib/gdzieKupic/serwer";
import { pobierzOfertyCeneo } from "@/lib/gdzieKupic/ceneo";
import { DOMYSLNA_WAZNOSC_GODZIN } from "@/lib/gdzieKupic/oferty";

type Stan = { ok?: string; blad?: string } | undefined;
const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const BRAK_BAZY = { blad: "Brak bazy danych." };
const pierwszyBlad = (e: z.ZodError) => e.issues[0]?.message ?? "Niepoprawne dane.";

const httpsLubPusty = z.string().trim().max(2000).refine((v) => !v || /^https:\/\//i.test(v), "Adres musi zaczynać się od https://.").transform((v) => v || null);

const schematZrodla = z.object({
  sklep: z.string().trim().min(2, "Nazwa sklepu: min. 2 znaki.").max(80, "Nazwa sklepu: maks. 80 znaków."),
  rodzaj: z.enum(["FEED_XML", "FEED_CSV", "CENEO_API", "RECZNE"], { message: "Wybierz rodzaj źródła." }),
  adresFeedu: httpsLubPusty,
  szablonLinku: z.string().trim().max(2000).transform((v) => v || null)
    .refine((v) => v == null || linkPartnerski("https://sklep.example/oferta", v) != null, "Szablon linku musi być adresem https z miejscem {url} albo {url_surowy}."),
  program: z.string().trim().max(120).transform((v) => v || null),
  waznoscGodzin: z.coerce.number({ message: "Ważność: podaj liczbę godzin." }).int("Ważność: liczba całkowita.").min(1, "Ważność: min. 1 godzina.").max(24 * 365, "Ważność: maks. rok."),
  notatka: z.string().trim().max(500).transform((v) => v || null),
});

const daneZrodla = (f: FormData) => schematZrodla.safeParse({
  sklep: t(f, "sklep"), rodzaj: t(f, "rodzaj"), adresFeedu: t(f, "adresFeedu"), szablonLinku: t(f, "szablonLinku"),
  program: t(f, "program"), waznoscGodzin: t(f, "waznoscGodzin") || String(DOMYSLNA_WAZNOSC_GODZIN), notatka: t(f, "notatka"),
});

export async function dodajZrodlo(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = daneZrodla(f);
  if (!w.success) return { blad: pierwszyBlad(w.error) };
  if (await db().zrodloOfert.findUnique({ where: { sklep: w.data.sklep } })) return { blad: "Sklep o tej nazwie już istnieje." };
  const demo = f.get("demo") === "on";
  const z_ = await db().$transaction(async (tx) => {
    const r = await tx.zrodloOfert.create({ data: { ...w.data, demo } });
    await tx.logAudytu.create({ data: { akcja: "zrodloOfert.dodanie", obiekt: "ZrodloOfert", obiektId: r.id, uzytkownikId: s.uid, zmiany: { kto: s.email, ...w.data, demo } } });
    return r;
  });
  revalidatePath("/panel/gdzie-kupic");
  redirect(`/panel/gdzie-kupic/${z_.id}`);
}

export async function zapiszZrodlo(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = daneZrodla(f);
  if (!w.success) return { blad: pierwszyBlad(w.error) };
  const przed = await db().zrodloOfert.findUnique({ where: { id } });
  if (!przed) return { blad: "Nie znaleziono źródła." };
  if (await db().zrodloOfert.findFirst({ where: { sklep: w.data.sklep, NOT: { id } } })) return { blad: "Sklep o tej nazwie już istnieje." };
  const aktywne = f.get("aktywne") === "on";
  await db().$transaction(async (tx) => {
    await tx.zrodloOfert.update({ where: { id }, data: { ...w.data, aktywne } });
    await tx.logAudytu.create({ data: { akcja: "zrodloOfert.zmiana", obiekt: "ZrodloOfert", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: { sklep: przed.sklep, szablonLinku: przed.szablonLinku, waznoscGodzin: przed.waznoscGodzin, aktywne: przed.aktywne }, po: { ...w.data, aktywne } } } });
  });
  revalidatePath(`/panel/gdzie-kupic/${id}`);
  revalidatePath("/panel/gdzie-kupic");
  return { ok: "Zapisano." };
}

export async function pobierzZAdresu(id: string, _: Stan): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = await pobierzFeedZAdresu(id, s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/panel/gdzie-kupic/${id}`);
  return { ok: `Pobrano: ${w.dopasowane} ofert dopasowanych, ${w.doKolejki} do ręcznego dopasowania, ${w.wylaczone} wyłączonych, ${w.bledy} błędów.` };
}

export async function pobierzZCeneo(id: string, _: Stan): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = await pobierzOfertyCeneo();
  if (!w.ok) return { blad: w.blad };
  const r = await zapiszFeed(id, { format: "csv", pozycje: w.pozycje, bledy: [] }, "Ceneo API", s.email);
  revalidatePath(`/panel/gdzie-kupic/${id}`);
  return { ok: `Pobrano z Ceneo: ${r.dopasowane} ofert dopasowanych, ${r.doKolejki} do ręcznego dopasowania.` };
}

/** Ręczne włączenie / wyłączenie jednej oferty (np. błędna cena w feedzie). */
export async function przelaczOferte(ofertaId: string, _: Stan): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const o = await db().ofertaSklepu.findUnique({ where: { id: ofertaId } });
  if (!o) return { blad: "Nie znaleziono oferty." };
  await db().$transaction([
    db().ofertaSklepu.update({ where: { id: ofertaId }, data: { aktywna: !o.aktywna } }),
    db().logAudytu.create({ data: { akcja: o.aktywna ? "oferta.wylaczenie" : "oferta.wlaczenie", obiekt: "OfertaSklepu", obiektId: ofertaId, uzytkownikId: s.uid, zmiany: { kto: s.email } } }),
  ]);
  revalidatePath(`/panel/gdzie-kupic/${o.zrodloId}`);
  return { ok: o.aktywna ? "Oferta wyłączona." : "Oferta włączona – pojawi się na stronie, jeśli jest aktualna." };
}

/**
 * Kolejka dopasowań: powiązanie pozycji feedu z produktem. Od razu tworzy ofertę z danymi z ostatniego importu
 * (aktualizacja = data, w której pozycja ostatnio wystąpiła w feedzie – nie „teraz”, żeby nie odświeżać starej ceny).
 */
export async function powiaz(dopasowanieId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const produktId = t(f, "produktId");
  const [d, p] = await Promise.all([db().dopasowanieOferty.findUnique({ where: { id: dopasowanieId } }), produktId ? db().produkt.findUnique({ where: { id: produktId } }) : null]);
  if (!d) return { blad: "Nie znaleziono pozycji." };
  if (!p) return { blad: "Wybierz produkt z listy." };
  await db().$transaction(async (tx) => {
    await tx.dopasowanieOferty.update({ where: { id: d.id }, data: { status: "POWIAZANE", produktId: p.id, zdecydowal: s.email } });
    if (d.url && d.cenaBrutto) {
      const dane = { produktId: p.id, url: d.url, cenaBrutto: d.cenaBrutto, aktualizacja: d.ostatnio, aktywna: true };
      await tx.ofertaSklepu.upsert({ where: { zrodloId_klucz: { zrodloId: d.zrodloId, klucz: d.klucz } }, create: { zrodloId: d.zrodloId, klucz: d.klucz, ...dane }, update: dane });
    }
    await tx.logAudytu.create({ data: { akcja: "dopasowanieOferty.powiazanie", obiekt: "DopasowanieOferty", obiektId: d.id, uzytkownikId: s.uid, zmiany: { kto: s.email, klucz: d.klucz, produkt: p.slug } } });
  });
  revalidatePath("/panel/gdzie-kupic/dopasowania");
  return { ok: "Powiązano. Kolejne importy dopasują tę pozycję automatycznie." };
}

export async function pomin(dopasowanieId: string, _: Stan): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const d = await db().dopasowanieOferty.findUnique({ where: { id: dopasowanieId } });
  if (!d) return { blad: "Nie znaleziono pozycji." };
  await db().dopasowanieOferty.update({ where: { id: d.id }, data: { status: "POMINIETE", zdecydowal: s.email } });
  revalidatePath("/panel/gdzie-kupic/dopasowania");
  return { ok: "Pominięto – ta pozycja nie wróci do kolejki." };
}

/** Pominięcie wszystkich oczekujących pozycji sklepu (feed całego sklepu ma zwykle dużo towarów spoza katalogu). */
export async function pominWszystkie(zrodloId: string, _: Stan): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const r = await db().dopasowanieOferty.updateMany({ where: { zrodloId, status: "OCZEKUJE" }, data: { status: "POMINIETE", zdecydowal: s.email } });
  await db().logAudytu.create({ data: { akcja: "dopasowanieOferty.pominieciePelne", obiekt: "ZrodloOfert", obiektId: zrodloId, uzytkownikId: s.uid, zmiany: { kto: s.email, ile: r.count } } });
  revalidatePath("/panel/gdzie-kupic/dopasowania");
  return { ok: `Pominięto ${r.count} pozycji.` };
}
