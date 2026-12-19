"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { schematProfilu } from "@/lib/hurtownie/mapowanie";
import { odrzucImport, powiazRecznie, przeliczImport, zatwierdzImport } from "@/lib/hurtownie/serwer";
import { KLUCZ_VAT } from "@/lib/hurtownie/ceny";
import { normalizujEan, normalizujKod, oczyscEan, parsujLiczbe, poprawnyEan, wariantyEan } from "@/lib/hurtownie/csv";
import { polnocWarszawy } from "@/lib/strefaCzasowa";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const pierwszyBlad = (e: z.ZodError) => e.issues[0]?.message ?? "Niepoprawne dane.";
const BRAK_BAZY = { blad: "Brak bazy danych." };

const schematHurtowni = z.object({
  nazwa: z.string().trim().min(2, "Nazwa hurtowni: min. 2 znaki.").max(80, "Nazwa hurtowni: maks. 80 znaków."),
  email: z.union([z.literal(""), z.email("Niepoprawny adres e-mail.")]).transform((v) => v || null),
  notatka: z.string().trim().max(500).transform((v) => v || null),
});

export async function dodajHurtownie(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = schematHurtowni.safeParse({ nazwa: t(f, "nazwa"), email: t(f, "email").trim(), notatka: t(f, "notatka") });
  if (!w.success) return { blad: pierwszyBlad(w.error) };
  if (await db().hurtownia.findUnique({ where: { nazwa: w.data.nazwa } })) return { blad: "Hurtownia o tej nazwie już istnieje." };
  const demo = f.get("demo") === "on";
  const h = await db().$transaction(async (tx) => {
    const r = await tx.hurtownia.create({ data: { ...w.data, demo } });
    await tx.logAudytu.create({ data: { akcja: "hurtownia.dodanie", obiekt: "Hurtownia", obiektId: r.id, uzytkownikId: s.uid, zmiany: { kto: s.email, ...w.data, demo } } });
    return r;
  });
  revalidatePath("/panel/ceny");
  redirect(`/panel/ceny/hurtownie/${h.id}`);
}

/** Nowy albo edytowany profil mapowania (id w formularzu = edycja). */
export async function zapiszProfil(hurtowniaId: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = schematProfilu.safeParse({
    nazwa: t(f, "nazwa"), kodowanie: t(f, "kodowanie"), separator: t(f, "separator"), dziesietny: t(f, "dziesietny"),
    naglowek: f.get("naglowek") === "on", pominWierszy: t(f, "pominWierszy") || "0",
    kolumny: Object.fromEntries(["ean", "kodProducenta", "nazwa", "cenaZakupuNetto", "dostepnosc", "jednostka"].map((k) => [k, t(f, `k_${k}`)])),
  });
  if (!w.success) return { blad: pierwszyBlad(w.error) };
  const id = t(f, "id");
  const dane = { ...w.data, kolumny: w.data.kolumny as Prisma.InputJsonValue, zmienil: s.email };
  const konflikt = await db().profilMapowania.findFirst({ where: { hurtowniaId, nazwa: w.data.nazwa, ...(id ? { NOT: { id } } : {}) } });
  if (konflikt) return { blad: "Profil o tej nazwie już istnieje." };
  const przed = id ? await db().profilMapowania.findFirst({ where: { id, hurtowniaId } }) : null;
  if (id && !przed) return { blad: "Nie znaleziono profilu." };
  await db().$transaction(async (tx) => {
    const r = przed ? await tx.profilMapowania.update({ where: { id: przed.id }, data: dane }) : await tx.profilMapowania.create({ data: { ...dane, hurtowniaId } });
    await tx.logAudytu.create({ data: { akcja: przed ? "profilMapowania.zmiana" : "profilMapowania.dodanie", obiekt: "ProfilMapowania", obiektId: r.id, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: przed ? { nazwa: przed.nazwa, kolumny: przed.kolumny, separator: przed.separator, kodowanie: przed.kodowanie, dziesietny: przed.dziesietny } : null, po: w.data } as Prisma.InputJsonValue } });
  });
  revalidatePath(`/panel/ceny/hurtownie/${hurtowniaId}`);
  return { ok: przed ? "Zapisano profil. Otwarte podglądy importów przelicz ponownie." : "Dodano profil." };
}

// Północ wskazanego dnia w czasie polskim (nie w strefie serwera).
const dataOd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę obowiązywania cen.").transform((v, ctx) => {
  const d = polnocWarszawy(v);
  if (!d) { ctx.addIssue({ code: "custom", message: "Niepoprawna data." }); return z.NEVER; }
  return d;
});

export async function przelicz(id: string, _: StanCennika): Promise<StanCennika> {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = await przeliczImport(id);
  revalidatePath(`/panel/ceny/importy/${id}`);
  return w.ok ? { ok: "Przeliczono z bieżącym profilem i powiązaniami." } : { blad: w.blad };
}

export async function zatwierdz(id: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = await zatwierdzImport(id, s, t(f, "skrot"));
  revalidatePath(`/panel/ceny/importy/${id}`);
  return w.ok ? { ok: `Zapisano ${w.zapisane} nowych cen w historii (poprzednie zostają).` } : { blad: w.blad };
}

export async function odrzuc(id: string, _: StanCennika): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = await odrzucImport(id, s);
  revalidatePath(`/panel/ceny/importy/${id}`);
  return w.ok ? { ok: "Import odrzucony – ceny nie zostały zapisane." } : { blad: w.blad };
}

export async function powiaz(importId: string, klucz: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const slug = t(f, "slug").trim();
  if (!slug) return { blad: "Wpisz adres (slug) produktu." };
  const w = await powiazRecznie(importId, klucz, slug, s);
  revalidatePath(`/panel/ceny/importy/${importId}`);
  return w.ok ? { ok: "Powiązano – zapamiętane dla kolejnych importów tej hurtowni." } : { blad: w.blad };
}

/** Stawka VAT do ceny sprzedaży (Konfiguracja). Puste = do ustalenia → „wycena po kontakcie”. */
export async function zapiszVat(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const surowa = t(f, "vat").trim();
  const proc = surowa === "" ? null : parsujLiczbe(surowa);
  if (surowa !== "" && (proc == null || proc < 0 || proc > 100)) return { blad: "Stawka VAT: liczba od 0 do 100 albo puste pole (do ustalenia)." };
  const wartosc = { proc };
  const przed = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_VAT } });
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz: KLUCZ_VAT }, update: { wartosc, zatwierdzil: s.email }, create: { klucz: KLUCZ_VAT, wartosc, zatwierdzil: s.email } }),
    db().logAudytu.create({ data: { akcja: "konfiguracja.stawkaVatCen", obiekt: "Konfiguracja", obiektId: KLUCZ_VAT, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: (przed?.wartosc ?? null) as Prisma.InputJsonValue, po: wartosc } } }),
  ]);
  revalidatePath("/panel/ceny/marze");
  return { ok: proc == null ? "Stawka VAT: do ustalenia (ceny z hurtowni → wycena po kontakcie)." : "Zapisano stawkę VAT." };
}

const schematMarzy = z.object({
  zakres: z.enum(["GLOBALNA", "KATEGORIA", "PRODUCENT", "PRODUKT"], { message: "Wybierz zakres reguły." }),
  cel: z.string().trim().max(200),
  marza: z.string().trim().max(20),
  obowiazujeOd: dataOd,
  notatka: z.string().trim().max(300).transform((v) => v || null),
});

/** Nowy wiersz reguły marży (historia – nic nie jest nadpisywane). Puste pole marży = wyłączenie reguły dla zakresu. */
export async function dodajRegule(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const w = schematMarzy.safeParse({ zakres: t(f, "zakres"), cel: t(f, "cel"), marza: t(f, "marza"), obowiazujeOd: t(f, "obowiazujeOd"), notatka: t(f, "notatka") });
  if (!w.success) return { blad: pierwszyBlad(w.error) };
  const d = w.data;
  const marzaProc = d.marza === "" ? null : parsujLiczbe(d.marza);
  if (d.marza !== "" && (marzaProc == null || marzaProc < 0 || marzaProc > 1000)) return { blad: "Marża: liczba od 0 do 1000 (%) albo puste pole, aby wyłączyć regułę." };
  const cel: { kategoriaId?: string; producentId?: string; produktId?: string } = {};
  if (d.zakres === "KATEGORIA") {
    const k = await db().kategoria.findUnique({ where: { slug: d.cel } });
    if (!k) return { blad: "Wybierz kategorię." };
    cel.kategoriaId = k.id;
  } else if (d.zakres === "PRODUCENT") {
    const p = await db().producent.findUnique({ where: { nazwa: d.cel } });
    if (!p) return { blad: "Wybierz producenta." };
    cel.producentId = p.id;
  } else if (d.zakres === "PRODUKT") {
    const p = await db().produkt.findUnique({ where: { slug: d.cel } });
    if (!p) return { blad: "Nie znaleziono produktu o takim adresie (slug)." };
    cel.produktId = p.id;
  }
  await db().$transaction(async (tx) => {
    const r = await tx.regulaMarzy.create({ data: { zakres: d.zakres, ...cel, marzaProc, obowiazujeOd: d.obowiazujeOd, autor: s.email, notatka: d.notatka } });
    await tx.logAudytu.create({ data: { akcja: "marza.regula", obiekt: "RegulaMarzy", obiektId: r.id, uzytkownikId: s.uid, zmiany: { kto: s.email, zakres: d.zakres, cel: d.cel || null, marzaProc, obowiazujeOd: d.obowiazujeOd.toISOString() } } });
  });
  revalidatePath("/panel/ceny/marze");
  return { ok: marzaProc == null ? "Zapisano wyłączenie reguły." : "Zapisano regułę marży." };
}

/** EAN i kod producenta produktu – potrzebne do automatycznego dopasowania cenników hurtowni. */
export async function zapiszIdentyfikatory(slug: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return BRAK_BAZY;
  const p = await db().produkt.findUnique({ where: { slug } });
  if (!p) return { blad: "Nie znaleziono produktu." };
  const ean = oczyscEan(t(f, "ean")) || null; // zapis tak, jak wpisano; porównania po GTIN-14
  const kod = t(f, "kodProducenta").trim().slice(0, 80) || null;
  if (ean && !poprawnyEan(ean)) return { blad: "Niepoprawny EAN (8, 12, 13 albo 14 cyfr z poprawną cyfrą kontrolną)." };
  if (kod && !normalizujKod(kod)) return { blad: "Kod producenta nie może składać się z samych separatorów." };
  if (ean) {
    const inny = await db().produkt.findFirst({ where: { ean: { in: wariantyEan(normalizujEan(ean)) }, NOT: { id: p.id } }, select: { slug: true } });
    if (inny) return { blad: `Ten EAN ma już produkt ${inny.slug}.` };
  }
  try {
    await db().$transaction([
      db().produkt.update({ where: { id: p.id }, data: { ean, kodProducenta: kod } }),
      db().logAudytu.create({ data: { akcja: "produkt.identyfikatory", obiekt: "Produkt", obiektId: p.id, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: { ean: p.ean, kodProducenta: p.kodProducenta }, po: { ean, kodProducenta: kod } } } }),
    ]);
  } catch (e) {
    // Wyścig: ktoś w międzyczasie zapisał ten EAN innemu produktowi (unikalny indeks).
    if ((e as { code?: string } | null)?.code === "P2002") return { blad: "Ten EAN ma już inny produkt." };
    throw e;
  }
  revalidatePath(`/panel/produkty/${slug}`);
  return { ok: "Zapisano identyfikatory." };
}
