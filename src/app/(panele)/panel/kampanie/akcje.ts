"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import type { StanAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { zapiszUstawieniaModulu } from "@/lib/moduly/zapis";
import { KLUCZ_OFERT, KLUCZ_REKLAM } from "@/lib/moduly/flagi";
import { kampaniaZFormularza, zakresKampanii, type DaneKampanii } from "@/lib/reklamy/walidacja";
import { decyzjaKampanii, moznaEdytowac, type Decyzja } from "@/lib/reklamy/przejscia";
import { utworzFaktureKampanii } from "@/lib/reklamy/baza";
import { wczytajFaktury } from "@/lib/portfel/serwer";
import { przygotujPlik, zapiszSprawdzony } from "@/lib/pliki/serwer";
import { usunZDysku } from "@/lib/pliki/katalog";
import { LIMIT_DOKUMENTU, TYPY_PODGLADU } from "@/lib/pliki/sygnatury";
import { trybDemo } from "@/lib/portfel/tryb";

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}

const audyt = (tx: Prisma.TransactionClient, akcja: string, id: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt: "KampaniaReklamowa", obiektId: id, zmiany: zmiany as Prisma.InputJsonValue } });

const doBazy = (d: DaneKampanii) => {
  const { cena, od, do: do_, ...reszta } = d;
  return { ...reszta, cenaGrosze: cena, ...zakresKampanii(od, do_) };
};

const pierwszyBlad = (w: ReturnType<typeof kampaniaZFormularza>) => (w.success ? null : w.error.issues[0]?.message ?? "Niepoprawne dane.");

export async function przelaczModul(klucz: typeof KLUCZ_REKLAM | typeof KLUCZ_OFERT, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  if (klucz !== KLUCZ_REKLAM && klucz !== KLUCZ_OFERT) return { blad: "Nieznany moduł." };
  await zapiszUstawieniaModulu(klucz, { wlaczony: f.get("wlaczony") === "on" }, s.email);
  revalidatePath("/panel/kampanie");
  revalidatePath("/panel/oferty");
  revalidatePath("/panel/moduly");
  return { ok: "Zapisano." };
}

export async function utworzKampanie(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const w = kampaniaZFormularza(f);
  if (!w.success) return { blad: pierwszyBlad(w)! };
  const k = await db().$transaction(async (tx) => {
    const k = await tx.kampaniaReklamowa.create({ data: { ...doBazy(w.data), utworzyl: s.email, demo: trybDemo() } });
    await audyt(tx, "kampania.utworzenie", k.id, { kto: s.email, slot: k.slot, cenaGrosze: k.cenaGrosze });
    return k;
  });
  redirect(`/panel/kampanie/${k.id}`);
}

export async function edytujKampanie(id: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const k = await db().kampaniaReklamowa.findUnique({ where: { id } });
  if (!k) return { blad: "Nie znaleziono kampanii." };
  if (!moznaEdytowac(k.status)) return { blad: "Edycja możliwa tylko w szkicu albo po odrzuceniu." };
  const w = kampaniaZFormularza(f);
  if (!w.success) return { blad: pierwszyBlad(w)! };
  await db().$transaction(async (tx) => {
    const n = await tx.kampaniaReklamowa.updateMany({ where: { id, status: k.status }, data: { ...doBazy(w.data), status: "SZKIC" } });
    if (!n.count) throw new Error("Kampania zmieniła się w międzyczasie.");
    await audyt(tx, "kampania.edycja", id, { kto: s.email, slot: w.data.slot, cenaGrosze: w.data.cena });
  });
  revalidatePath(`/panel/kampanie/${id}`);
  return { ok: "Zapisano zmiany (status: szkic)." };
}

export async function wgrajKreacje(id: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const k = await db().kampaniaReklamowa.findUnique({ where: { id } });
  if (!k) return { blad: "Nie znaleziono kampanii." };
  if (!moznaEdytowac(k.status)) return { blad: "Kreację zmienia się w szkicu albo po odrzuceniu." };
  const plik = f.get("kreacja");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Wybierz plik obrazu (JPG, PNG albo WebP)." };
  const p = await przygotujPlik(plik, { dozwolone: TYPY_PODGLADU, maksBajtow: LIMIT_DOKUMENTU });
  if (!p.ok) return { blad: p.blad };
  let nowyKlucz = null as string | null; // ustawiane w transakcji
  let staryKlucz = null as string | null;
  try {
    await db().$transaction(async (tx) => {
      const { id: plikId } = await zapiszSprawdzony({ plik: p.plik, rodzaj: "kreacja", tx });
      nowyKlucz = (await tx.plik.findUniqueOrThrow({ where: { id: plikId }, select: { klucz: true } })).klucz;
      // Warunek na status: kampania zaakceptowana w międzyczasie nie dostanie niesprawdzonej kreacji.
      const n = await tx.kampaniaReklamowa.updateMany({ where: { id, status: k.status, kreacjaPlikId: k.kreacjaPlikId }, data: { kreacjaPlikId: plikId } });
      if (!n.count) throw new KonfliktKampanii();
      if (k.kreacjaPlikId) {
        const stary = await tx.plik.update({ where: { id: k.kreacjaPlikId }, data: { usunieto: new Date() } });
        staryKlucz = stary.klucz;
      }
      await audyt(tx, "kampania.kreacja", id, { kto: s.email, plikId, poprzedniPlikId: k.kreacjaPlikId, typ: p.plik.typ, rozmiar: p.plik.bajty.length });
    });
  } catch (e) {
    // Transakcja wycofana: nowy plik nie ma wpisu w bazie – usuwamy go z dysku.
    if (nowyKlucz) await usunZDysku(nowyKlucz).catch(() => {});
    if (e instanceof KonfliktKampanii) return { blad: "Kampania zmieniła się w międzyczasie – odśwież stronę." };
    throw e;
  }
  // Poprzednia kreacja oznaczona jako usunięta; treść usuwamy z dysku po zapisie (błąd dysku nie cofa zmiany).
  if (staryKlucz) await usunZDysku(staryKlucz).catch((e) => console.error("Kampania: nie usunięto poprzedniej kreacji z dysku:", (e as Error).message));
  revalidatePath(`/panel/kampanie/${id}`);
  return { ok: "Kreacja zapisana – czeka na akceptację nadzoru razem z kampanią." };
}

class KonfliktKampanii extends Error {}

const DECYZJE: Decyzja[] = ["zglos", "akceptuj", "odrzuc", "wstrzymaj", "wznow", "zakoncz"];

export async function decyzja(id: string, d: Decyzja, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  if (!DECYZJE.includes(d)) return { blad: "Nieznana decyzja." };
  const k = await db().kampaniaReklamowa.findUnique({ where: { id }, include: { kreacja: true } });
  if (!k) return { blad: "Nie znaleziono kampanii." };
  const powod = String(f.get("powod") ?? "").trim().slice(0, 500);
  const w = decyzjaKampanii(k.status, d, { maKreacje: !!k.kreacja && !k.kreacja.usunieto, powod });
  if (!w.ok) return { blad: w.blad };
  await db().$transaction(async (tx) => {
    const n = await tx.kampaniaReklamowa.updateMany({
      where: { id, status: k.status },
      data: {
        status: w.na,
        ...(d === "akceptuj" ? { zaakceptowal: s.email, zaakceptowano: new Date(), powodOdrzucenia: null } : {}),
        ...(d === "odrzuc" ? { powodOdrzucenia: powod, zaakceptowal: null, zaakceptowano: null } : {}),
      },
    });
    if (!n.count) throw new Error("Kampania zmieniła się w międzyczasie.");
    // Akceptacja kampanii = sprawdzenie kreacji (zielony status pliku – dopiero wtedy obraz jest publiczny).
    if (d === "akceptuj" && k.kreacjaPlikId) await tx.plik.update({ where: { id: k.kreacjaPlikId }, data: { status: "ZIELONY", sprawdzil: s.email, sprawdzono: new Date() } });
    if (d === "odrzuc" && k.kreacjaPlikId) await tx.plik.update({ where: { id: k.kreacjaPlikId }, data: { status: "CZERWONY", sprawdzil: s.email, sprawdzono: new Date(), notatka: powod } });
    await audyt(tx, `kampania.${d}`, id, { kto: s.email, przed: k.status, po: w.na, powod: powod || null });
  });
  revalidatePath(`/panel/kampanie/${id}`);
  revalidatePath("/panel/kampanie");
  return { ok: "Zapisano." };
}

export async function fakturaKampanii(id: string, _: StanAkcji): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await utworzFaktureKampanii(db(), id, await wczytajFaktury(), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/panel/kampanie/${id}`);
  return { ok: "Faktura robocza gotowa – wyślesz ją do KSeF w zakładce „Faktury i KSeF”." };
}
