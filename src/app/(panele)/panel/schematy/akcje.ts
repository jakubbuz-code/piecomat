"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { kategorie, osprzet, produkty } from "@/lib/demo/katalog";
import { brakiDoZatwierdzenia, IdSchematu, parsujSchemat, schematZFormularza } from "@/lib/silnik/schematy";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const tekst = (f: FormData, k: string) => (typeof f.get(k) === "string" ? String(f.get(k)) : undefined);
const lista = (f: FormData, k: string) => f.getAll(k).filter((v): v is string => typeof v === "string");

/** Id schematu z formularza (zod). Pusty przy nowym schemacie, gdy `wymagane` = false. */
function idZFormularza(f: FormData, wymagane: boolean): { ok: true; id: string | null } | { ok: false; blad: string } {
  const t = tekst(f, "id")?.trim() ?? "";
  if (!t && !wymagane) return { ok: true, id: null };
  const w = IdSchematu.safeParse(t);
  return w.success ? { ok: true, id: w.data } : { ok: false, blad: w.error.issues[0]?.message ?? "Niepoprawny identyfikator schematu." };
}

/** Dodanie albo edycja schematu. Każdy zapis ustawia SZKIC – zmieniony schemat trzeba zatwierdzić ponownie. */
export async function zapiszSchemat(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const idF = idZFormularza(f, false);
  if (!idF.ok) return { blad: idF.blad };
  const w = schematZFormularza({
    nazwa: tekst(f, "nazwa"), producent: tekst(f, "producent"), kategorie: lista(f, "kategorie"), produkty: tekst(f, "produkty"),
    ogrzewanie: lista(f, "ogrzewanie"), uklad: tekst(f, "uklad"), warunkiOpis: tekst(f, "warunkiOpis"), elementy: tekst(f, "elementy"),
    zrodloDokument: tekst(f, "zrodloDokument"), zrodloUrl: tekst(f, "zrodloUrl"), zrodloStrona: tekst(f, "zrodloStrona"), zrodloData: tekst(f, "zrodloData"),
    licencja: tekst(f, "licencja"), notatka: tekst(f, "notatka"),
  }, kategorie.map((k) => k.slug), { produkty: produkty.map((p) => p.slug), osprzet: osprzet.map((o) => o.slug) });
  if (!w.ok) return { blad: w.blad };
  const id = idF.id;
  // Zapis przez nadzór = treść z dokumentu producenta, nie dane pokazowe: `demo` zawsze false.
  const dane = {
    ...w.dane, warunki: w.dane.warunki as Prisma.InputJsonValue, elementy: w.dane.elementy as unknown as Prisma.InputJsonValue,
    status: "SZKIC" as const, zatwierdzil: null, zatwierdzono: null, demo: false,
  };
  if (id) {
    const stary = await db().schematProducenta.findUnique({ where: { id } });
    if (!stary) return { blad: "Nie znaleziono schematu." };
    await db().$transaction([
      db().schematProducenta.update({ where: { id }, data: dane }),
      db().logAudytu.create({ data: { akcja: "schematy.edycja", obiekt: "SchematProducenta", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, poprzedniStatus: stary.status, poprzednioDemo: stary.demo, dane: w.dane as unknown as Prisma.InputJsonValue } } }),
    ]);
  } else {
    const nowy = await db().schematProducenta.create({ data: { ...dane, przygotowal: s.email } });
    await db().logAudytu.create({ data: { akcja: "schematy.nowy", obiekt: "SchematProducenta", obiektId: nowy.id, uzytkownikId: s.uid, zmiany: { kto: s.email, dane: w.dane as unknown as Prisma.InputJsonValue } } });
  }
  revalidatePath("/panel/schematy");
  return { ok: id ? "Zapisano zmiany – schemat wrócił do szkicu i wymaga zatwierdzenia." : "Dodano szkic schematu." };
}

/** Zatwierdzenie przez nadzór techniczny. Wymaga źródła (dokument + strona), kategorii i elementów. */
export async function zatwierdzSchemat(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const idF = idZFormularza(f, true);
  if (!idF.ok) return { blad: idF.blad };
  const id = idF.id!;
  const r = await db().schematProducenta.findUnique({ where: { id } });
  if (!r) return { blad: "Nie znaleziono schematu." };
  const braki = brakiDoZatwierdzenia(parsujSchemat(r));
  if (braki.length) return { blad: `Nie można zatwierdzić: ${braki.join(" ")}` };
  await db().$transaction([
    db().schematProducenta.update({ where: { id }, data: { status: "ZATWIERDZONY", zatwierdzil: s.email, zatwierdzono: new Date() } }),
    db().logAudytu.create({ data: { akcja: "schematy.zatwierdz", obiekt: "SchematProducenta", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email } } }),
  ]);
  revalidatePath("/panel/schematy");
  return { ok: "Zatwierdzono – schemat jest używany w doborze." };
}

/** Wycofanie schematu – przestaje być używany w doborze. */
export async function wycofajSchemat(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const idF = idZFormularza(f, true);
  if (!idF.ok) return { blad: idF.blad };
  const id = idF.id!;
  const r = await db().schematProducenta.findUnique({ where: { id } });
  if (!r) return { blad: "Nie znaleziono schematu." };
  await db().$transaction([
    db().schematProducenta.update({ where: { id }, data: { status: "WYCOFANY", zatwierdzil: null, zatwierdzono: null } }),
    db().logAudytu.create({ data: { akcja: "schematy.wycofaj", obiekt: "SchematProducenta", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, poprzedniStatus: r.status } } }),
  ]);
  revalidatePath("/panel/schematy");
  return { ok: "Wycofano – schemat nie jest używany." };
}
