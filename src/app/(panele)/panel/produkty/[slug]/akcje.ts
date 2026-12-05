"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { z } from "zod";
import { brakiDoZatwierdzenia, schematProduktu, schematWymogu } from "@/lib/produkty/walidacja";

export interface StanFormularza { ok?: string; bledy?: Record<string, string>; braki?: string[]; wartosci?: Record<string, string> }

const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

export async function zapiszProdukt(slug: string, _: StanFormularza | undefined, f: FormData): Promise<StanFormularza> {
  const sesja = await wymagajRoli("admin", "nadzor");
  const p = await db().produkt.findUnique({ where: { slug }, include: { kategoria: { include: { atrybuty: true } }, wymaganiaKominowe: true, ceny: { where: { hurtowniaId: null }, orderBy: { obowiazujeOd: "desc" }, take: 1 } } });
  if (!p) return { bledy: { _: "Nie znaleziono produktu." } };

  const w = schematProduktu.safeParse(Object.fromEntries(["klasa", "moc", "mocMin", "mocMax", "gwarancja", "wymaganiaGwarancji", "listaZum", "ekoprojekt", "wymaga3Faz", "opis", "zalety", "wady", "sourceUrl", "cena", "zrodloCeny"].map((k) => [k, t(f, k)])));
  // Po błędzie oddajemy wpisane wartości, żeby formularz ich nie zgubił.
  const wpisane = Object.fromEntries([...f.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")) as [string, string][]);
  if (!w.success) return { bledy: Object.fromEntries(w.error.issues.map((i) => [String(i.path[0]), i.message])), wartosci: wpisane };
  const d = w.data;

  const wymogi: (z.output<typeof schematWymogu> & { id: string })[] = [];
  for (const wk of p.wymaganiaKominowe) {
    const r = schematWymogu.safeParse({ klucz: wk.klucz, wartosc: t(f, `k-${wk.id}-w`), poziom: t(f, `k-${wk.id}-p`), sourceUrl: t(f, `k-${wk.id}-u`), strona: t(f, `k-${wk.id}-s`), data: t(f, `k-${wk.id}-d`) });
    if (!r.success) return { bledy: { [`k-${wk.id}`]: r.error.issues[0].message }, wartosci: wpisane };
    wymogi.push({ id: wk.id, ...r.data });
  }

  const atrybuty: Record<string, string | number | null> = {};
  for (const a of p.kategoria.atrybuty) {
    const v = t(f, `a-${a.klucz}`).trim();
    const n = Number(v.replace(",", "."));
    atrybuty[a.klucz] = v === "" ? null : Number.isFinite(n) ? n : v;
  }

  const przed = { klasa: p.klasa, moc: p.mocNominalnaKw?.toString() ?? null, listaZum: p.listaZum, sourceUrl: p.sourceUrl, atrybuty: p.atrybuty };
  const ostatniaCena = p.ceny[0]?.sprzedazBrutto?.toNumber() ?? null;

  await db().$transaction(async (tx) => {
    await tx.produkt.update({
      where: { id: p.id },
      data: {
        klasa: d.klasa, mocNominalnaKw: d.moc, mocMinKw: d.mocMin, mocMaxKw: d.mocMax, gwarancjaLata: d.gwarancja == null ? null : Math.round(d.gwarancja),
        wymaganiaGwarancji: d.wymaganiaGwarancji, listaZum: d.listaZum, listaZumSprawdzono: d.listaZum !== p.listaZum ? new Date() : p.listaZumSprawdzono,
        ekoprojekt: d.ekoprojekt, wymaga3Faz: d.wymaga3Faz, opis: d.opis, zalety: d.zalety, wady: d.wady, sourceUrl: d.sourceUrl,
        atrybuty: atrybuty as Prisma.InputJsonValue,
        // Każda zmiana danych wraca do weryfikacji (zatwierdza nadzór).
        status: "DO_WERYFIKACJI", zweryfikowano: null, zweryfikowal: null,
      },
    });
    for (const wk of wymogi) {
      await tx.wymaganieKominowe.update({ where: { id: wk.id }, data: { wartosc: wk.wartosc, poziom: wk.poziom, sourceUrl: wk.sourceUrl, stronaDokumentu: wk.strona == null ? null : Math.round(wk.strona), dataZrodla: wk.data, status: "DO_WERYFIKACJI" } });
    }
    if (d.cena != null && d.cena !== ostatniaCena) {
      await tx.cena.create({ data: { produktId: p.id, sprzedazBrutto: d.cena, zrodlo: d.zrodloCeny, autor: sesja.email } }); // historia cen (źródło 2: cena z panelu)
    }
    await tx.logAudytu.create({ data: { akcja: "produkt.zapis", obiekt: "Produkt", obiektId: p.id, zmiany: { kto: sesja.email, przed, po: { klasa: d.klasa, moc: d.moc, listaZum: d.listaZum, sourceUrl: d.sourceUrl, atrybuty, cena: d.cena } } as Prisma.InputJsonValue } });
  });
  revalidatePath(`/panel/produkty/${slug}`);
  return { ok: "Zapisano. Produkt wraca do statusu „do weryfikacji” do czasu zatwierdzenia przez nadzór." };
}

export async function zatwierdzProdukt(slug: string, _: StanFormularza | undefined): Promise<StanFormularza> {
  const sesja = await wymagajRoli("nadzor", "admin");
  const p = await db().produkt.findUnique({ where: { slug }, include: { wymaganiaKominowe: true } });
  if (!p) return { bledy: { _: "Nie znaleziono produktu." } };
  const braki = brakiDoZatwierdzenia({ sourceUrl: p.sourceUrl, wymagania: p.wymaganiaKominowe });
  if (braki.length) return { braki };
  const teraz = new Date();
  await db().$transaction([
    db().produkt.update({ where: { id: p.id }, data: { status: "ZWERYFIKOWANE", zweryfikowano: teraz, zweryfikowal: sesja.email } }),
    db().wymaganieKominowe.updateMany({ where: { produktId: p.id }, data: { status: "ZWERYFIKOWANE" } }),
    db().logAudytu.create({ data: { akcja: "produkt.zatwierdzenie", obiekt: "Produkt", obiektId: p.id, zmiany: { kto: sesja.email } } }),
  ]);
  revalidatePath(`/panel/produkty/${slug}`);
  return { ok: `Zatwierdzono przez ${sesja.email}.` };
}
