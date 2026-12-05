import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

/** Adapter SMS – dostawca do wyboru (sekcja 13). Mock zapisuje ostatnie wiadomości w pamięci (podgląd w trybie demo). */
export interface DostawcaSms { wyslij(telefon: string, tresc: string): Promise<void> }
export const ostatnieSmsMock: { telefon: string; tresc: string; kiedy: Date }[] = [];
export const smsMock: DostawcaSms = {
  async wyslij(telefon, tresc) {
    ostatnieSmsMock.unshift({ telefon, tresc, kiedy: new Date() });
    ostatnieSmsMock.length = Math.min(ostatnieSmsMock.length, 50);
  },
};

const WAZNOSC_MIN = 10;
const MAKS_PROB = 5;
const MAKS_WYSYLEK = 3;
const skrot = (kod: string, zapytanieId: string) => createHash("sha256").update(`${zapytanieId}:${kod}`).digest("hex");

export async function wyslijKodSms(zapytanieId: string, telefon: string, dostawca: DostawcaSms = smsMock): Promise<{ ok: boolean; blad?: string }> {
  const istniejacy = await db().kodSms.findUnique({ where: { zapytanieId } });
  if (istniejacy && istniejacy.wyslano >= MAKS_WYSYLEK) return { ok: false, blad: "Wysłaliśmy już maksymalną liczbę kodów. Zadzwonimy do Ciebie." };
  const kod = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const dane = { skrot: skrot(kod, zapytanieId), proby: 0, wygasa: new Date(Date.now() + WAZNOSC_MIN * 60_000) };
  await db().kodSms.upsert({ where: { zapytanieId }, update: { ...dane, wyslano: { increment: 1 } }, create: { zapytanieId, ...dane } });
  await dostawca.wyslij(telefon, `Piecomat: kod potwierdzenia zapytania ${kod}. Ważny ${WAZNOSC_MIN} min.`);
  return { ok: true };
}

export async function sprawdzKodSms(zapytanieId: string, kod: string): Promise<{ ok: boolean; blad?: string }> {
  const k = await db().kodSms.findUnique({ where: { zapytanieId } });
  if (!k) return { ok: false, blad: "Brak kodu dla tego zapytania." };
  if (k.potwierdzono) return { ok: true };
  if (k.proby >= MAKS_PROB) return { ok: false, blad: "Za dużo prób. Wyślij nowy kod." };
  if (k.wygasa < new Date()) return { ok: false, blad: "Kod wygasł. Wyślij nowy kod." };
  await db().kodSms.update({ where: { id: k.id }, data: { proby: { increment: 1 } } });
  const a = Buffer.from(skrot(kod.trim(), zapytanieId), "hex"), b = Buffer.from(k.skrot, "hex");
  if (!timingSafeEqual(a, b)) return { ok: false, blad: "Nieprawidłowy kod." };
  await db().kodSms.update({ where: { id: k.id }, data: { potwierdzono: new Date() } });
  return { ok: true };
}
