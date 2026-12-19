import type { Prisma } from "@/generated/prisma/client";
import { operatorPolaczen, type OperatorPolaczen } from "./operator";

/**
 * Nagrania rozmów pomostowych: odnośnik (URL u operatora) w PolaczenieTelefoniczne.nagranieUrl. Usunięcie danych klienta
 * (RODO) i koniec okresu przechowywania usuwają odnośnik w bazie, a potem nagranie u operatora.
 */

/** Usuwa odnośniki do nagrań w zapytaniu (w transakcji anonimizacji) i zwraca je do usunięcia u operatora. */
export async function usunNagraniaZapytania(tx: Prisma.TransactionClient, zapytanieId: string, teraz: Date): Promise<string[]> {
  const l = await tx.polaczenieTelefoniczne.findMany({ where: { zapytanieId, nagranieUrl: { not: null } }, select: { nagranieUrl: true } });
  if (!l.length) return [];
  await tx.polaczenieTelefoniczne.updateMany({ where: { zapytanieId, nagranieUrl: { not: null } }, data: { nagranieUrl: null, nagranieUsunieto: teraz } });
  return l.map((x) => x.nagranieUrl!);
}

/** Usunięcie nagrań u operatora po zapisie w bazie. Błąd operatora jest logowany – odnośnik w bazie już nie istnieje. */
export async function usunNagraniaUOperatora(urle: string[], operator: OperatorPolaczen = operatorPolaczen()) {
  for (const u of urle) await operator.usunNagranie(u).catch((e) => console.error("Nagranie: błąd usunięcia u operatora:", (e as Error).message));
}

/** Nagranie atrapy: 1 s ciszy (WAV PCM 8 kHz, 8 bit, mono) – do pokazania odsłuchu w trybie demo. */
export function cichyWav(sekundy = 1): Buffer {
  const probki = 8000 * sekundy;
  const b = Buffer.alloc(44 + probki, 0x80);
  b.write("RIFF", 0); b.writeUInt32LE(36 + probki, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(probki, 40);
  return b;
}
