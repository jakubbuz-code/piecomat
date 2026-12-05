import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { StatusZapytania } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { przekazDalej, zakonczPrzydzial } from "@/lib/czasReakcji/serwer";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { decyzjaKonfiguracji, mozeZglosic, przejscie, sprawdzPowod, type DecyzjaKonfiguracji, type Wynik } from "./przejscia";

/**
 * Operacje instalatora i nadzoru na zapytaniach zapisanych w bazie.
 * Wspólne dla panelu i API, żeby reguły były w jednym miejscu.
 * `kto`: e-mail zalogowanego użytkownika albo „api:<instalatorId>”.
 */

const log = (tx: Prisma.TransactionClient, akcja: string, obiektId: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt: "Zapytanie", obiektId, zmiany: zmiany as Prisma.InputJsonValue } });

async function mojeZapytanie(instalatorId: string, numer: string) {
  const z = await db().zapytanie.findUnique({ where: { numer }, include: { zgloszenie: true } });
  // Cudze i nieistniejące zapytania wyglądają tak samo: „nie znaleziono”.
  return z && z.instalatorId === instalatorId ? z : null;
}

export async function zmienStatus(instalatorId: string, numer: string, nowy: StatusZapytania, kto: string, powod?: string): Promise<Wynik & { poprzedni?: StatusZapytania }> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const w = przejscie(z.status, nowy);
  if (!w.ok) return w;
  if (nowy === "ODRZUCONE" && !powod?.trim()) return { ok: false, blad: "Odrzucenie wymaga powodu." };

  if (nowy === "ODRZUCONE") {
    await db().logAudytu.create({ data: { akcja: "zapytanie.odrzucenie", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto, instalatorId, powod } } });
    // Odrzucone zapytanie przechodzi do kolejnego instalatora z regionu albo do kolejki ręcznej (moduł 15a).
    await przekazDalej(z.id, "ODRZUCONY", zaleznosciProdukcyjne(), kto);
    return { ok: true, poprzedni: z.status };
  }
  await db().$transaction(async (tx) => {
    const przyjeto = z.przyjeto ?? (z.status === "PRZYDZIELONE" ? new Date() : null);
    if (z.status === "PRZYDZIELONE") await zakonczPrzydzial(tx, z.id, "PRZYJETY");
    await tx.zapytanie.update({ where: { id: z.id }, data: { status: nowy, przyjeto } });
    await log(tx, "zapytanie.status", z.id, { kto, przed: z.status, po: nowy, powod: powod ?? null });
  });
  return { ok: true, poprzedni: z.status };
}

export async function zglosNiepoprawne(instalatorId: string, numer: string, powod: string, opis: string, kto: string): Promise<Wynik> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const m = mozeZglosic(z.status, Boolean(z.zgloszenie));
  if (!m.ok) return m;
  const p = sprawdzPowod(powod, opis);
  if (!p.ok) return p;
  await db().$transaction(async (tx) => {
    await tx.zgloszenieNiepoprawne.create({ data: { zapytanieId: z.id, instalatorId, powod, opis: opis.trim() || null, zglosil: kto } });
    await log(tx, "zapytanie.zgloszenie", z.id, { kto, powod });
  });
  return { ok: true };
}

export async function rozpatrzZgloszenie(id: string, decyzja: "UZNANE" | "ODRZUCONE", uzasadnienie: string, kto: string): Promise<Wynik> {
  if (uzasadnienie.trim().length < 5) return { ok: false, blad: "Wpisz uzasadnienie decyzji (instalator je zobaczy)." };
  const zg = await db().zgloszenieNiepoprawne.findUnique({ where: { id } });
  if (!zg) return { ok: false, blad: "Nie znaleziono zgłoszenia." };
  if (zg.status !== "OCZEKUJE") return { ok: false, blad: "Zgłoszenie zostało już rozpatrzone." };
  await db().$transaction(async (tx) => {
    await tx.zgloszenieNiepoprawne.update({ where: { id }, data: { status: decyzja, uzasadnienie: uzasadnienie.trim(), rozpatrzyl: kto, rozpatrzono: new Date() } });
    // Zwrot opłaty do portfela: moduł portfela (15i) jeszcze nie istnieje; decyzja „UZNANE” jest podstawą zwrotu.
    await tx.logAudytu.create({ data: { akcja: `zgloszenie.${decyzja.toLowerCase()}`, obiekt: "ZgloszenieNiepoprawne", obiektId: id, zmiany: { kto, uzasadnienie: uzasadnienie.trim() } } });
  });
  return { ok: true };
}

/** Weryfikacja konfiguracji przez instalatora (sekcja 11): zatwierdzenie, poprawka z opisem albo oględziny. Historia w logu. */
export async function weryfikujKonfiguracje(instalatorId: string, numer: string, decyzja: DecyzjaKonfiguracji, uwagi: string, kto: string): Promise<Wynik> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const w = decyzjaKonfiguracji(z.status, decyzja, uwagi);
  if (!w.ok) return w;
  await db().$transaction(async (tx) => {
    await tx.zapytanie.update({ where: { id: z.id }, data: { konfiguracjaStatus: decyzja, konfiguracjaUwagi: uwagi.trim() || null } });
    await log(tx, "zapytanie.konfiguracja", z.id, { kto, przed: z.konfiguracjaStatus, po: decyzja, uwagi: uwagi.trim() || null });
  });
  return { ok: true };
}
