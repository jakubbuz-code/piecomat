"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { grupa, KluczWspolczynnikaZ, parsujZapis, szkicAktualny, walidujFormularzSzkicu, walidujFormularzZatwierdzenia, walidujPola, type ZapisWspolczynnika } from "@/lib/silnik/wspolczynniki";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const json = (z: ZapisWspolczynnika) => z as unknown as Prisma.InputJsonValue;
const tekst = (f: FormData, k: string) => (typeof f.get(k) === "string" ? String(f.get(k)) : undefined);

/** Klucz grupy z formularza (zod: długość) → definicja grupy albo null. */
const grupaZFormularza = (f: FormData) => {
  const k = KluczWspolczynnikaZ.safeParse(tekst(f, "klucz") ?? "");
  return k.success ? grupa(k.data) : undefined;
};

async function wczytaj(klucz: string) {
  const w = await db().konfiguracja.findUnique({ where: { klucz } });
  return { zapis: parsujZapis(w?.wartosc), zatwierdzil: w?.zatwierdzil ?? null };
}

/** Zapis szkicu wartości – NIE zmienia doboru, dopóki nadzór nie zatwierdzi. */
export async function zapiszSzkicWspolczynnika(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const pola = Object.fromEntries((grupaZFormularza(f)?.pola ?? []).map((p) => [p.pole, tekst(f, p.pole)]));
  const w = walidujFormularzSzkicu({ klucz: tekst(f, "klucz"), notatka: tekst(f, "notatka"), pola });
  if (!w.ok) return { blad: w.blad };
  const { def, notatka } = w;
  const { zapis, zatwierdzil } = await wczytaj(def.klucz);
  const nowy: ZapisWspolczynnika = { ...zapis, szkic: { wartosc: w.wartosc, zaproponowal: s.email, kiedy: new Date().toISOString(), notatka } };
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz: def.klucz }, update: { wartosc: json(nowy) }, create: { klucz: def.klucz, wartosc: json(nowy), zatwierdzil } }),
    db().logAudytu.create({ data: { akcja: "wspolczynniki.szkic", obiekt: "Konfiguracja", obiektId: def.klucz, uzytkownikId: s.uid, zmiany: { kto: s.email, szkic: w.wartosc, notatka } as Prisma.InputJsonValue } }),
  ]);
  revalidatePath("/panel/wspolczynniki");
  return { ok: "Zapisano szkic. Dobór używa go dopiero po zatwierdzeniu." };
}

/** Zatwierdzenie szkicu przez nadzór techniczny – od tej chwili wartość jest używana w doborze. */
export async function zatwierdzWspolczynnik(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const wf = walidujFormularzZatwierdzenia({ klucz: tekst(f, "klucz"), szkic: tekst(f, "szkic") });
  if (!wf.ok) return { blad: wf.blad };
  const { def } = wf;
  const { zapis } = await wczytaj(def.klucz);
  if (!zapis.szkic) return { blad: "Brak szkicu do zatwierdzenia." };
  // Zatwierdzamy tylko wersję, którą nadzór widział – szkic zmieniony w międzyczasie wymaga ponownego przejrzenia.
  if (!szkicAktualny(zapis, wf.znacznik)) return { blad: "Szkic zmienił się od wczytania strony. Odśwież stronę i sprawdź nowe wartości przed zatwierdzeniem." };
  const ponownie = walidujPola(def, Object.fromEntries(Object.entries(zapis.szkic.wartosc).map(([k, v]) => [k, v == null ? "" : String(v)])));
  if (!ponownie.ok) return { blad: ponownie.bledy.join(" ") };
  const nowy: ZapisWspolczynnika = { wartosc: ponownie.wartosc, demo: false, szkic: null, zatwierdzono: new Date().toISOString(), notatka: zapis.szkic.notatka ?? null };
  await db().$transaction([
    db().konfiguracja.update({ where: { klucz: def.klucz }, data: { wartosc: json(nowy), zatwierdzil: s.email } }),
    db().logAudytu.create({ data: { akcja: "wspolczynniki.zatwierdz", obiekt: "Konfiguracja", obiektId: def.klucz, uzytkownikId: s.uid, zmiany: { kto: s.email, poprzednia: zapis.wartosc, nowa: ponownie.wartosc, zaproponowal: zapis.szkic.zaproponowal, szkicZ: zapis.szkic.kiedy } as Prisma.InputJsonValue } }),
  ]);
  revalidatePath("/panel/wspolczynniki");
  return { ok: "Zatwierdzono – wartość jest używana w doborze." };
}

export async function odrzucSzkicWspolczynnika(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const def = grupaZFormularza(f);
  if (!def) return { blad: "Nieznany współczynnik." };
  const { zapis } = await wczytaj(def.klucz);
  if (!zapis.szkic) return { blad: "Brak szkicu." };
  await db().$transaction([
    db().konfiguracja.update({ where: { klucz: def.klucz }, data: { wartosc: json({ ...zapis, szkic: null }) } }),
    db().logAudytu.create({ data: { akcja: "wspolczynniki.odrzucSzkic", obiekt: "Konfiguracja", obiektId: def.klucz, uzytkownikId: s.uid, zmiany: { kto: s.email, szkic: zapis.szkic.wartosc } as Prisma.InputJsonValue } }),
  ]);
  revalidatePath("/panel/wspolczynniki");
  return { ok: "Odrzucono szkic." };
}

/** Wycofanie zatwierdzonej wartości: dobór wraca do wartości ze specyfikacji albo „do weryfikacji”. */
export async function wycofajWspolczynnik(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const def = grupaZFormularza(f);
  if (!def) return { blad: "Nieznany współczynnik." };
  const { zapis } = await wczytaj(def.klucz);
  if (!zapis.wartosc) return { blad: "Brak zatwierdzonej wartości." };
  await db().$transaction([
    db().konfiguracja.update({ where: { klucz: def.klucz }, data: { wartosc: json({ ...zapis, wartosc: null, demo: false, zatwierdzono: null }), zatwierdzil: null } }),
    db().logAudytu.create({ data: { akcja: "wspolczynniki.wycofaj", obiekt: "Konfiguracja", obiektId: def.klucz, uzytkownikId: s.uid, zmiany: { kto: s.email, poprzednia: zapis.wartosc } as Prisma.InputJsonValue } }),
  ]);
  revalidatePath("/panel/wspolczynniki");
  return { ok: "Wycofano wartość." };
}
