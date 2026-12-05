import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Magazyn plików na dysku: katalog z env KATALOG_PLIKOW (poza public/), pliki pod losowymi nazwami bez rozszerzeń.
 * Pliki serwuje wyłącznie trasa /api/pliki/[id] po sprawdzeniu uprawnień.
 */
export function katalogPlikow(env: Record<string, string | undefined> = process.env, cwd = process.cwd()): string {
  const k = path.resolve(cwd, env.KATALOG_PLIKOW || path.join("dane", "pliki"));
  const publiczny = path.resolve(cwd, "public");
  if (k === publiczny || k.startsWith(publiczny + path.sep)) throw new Error("KATALOG_PLIKOW nie może być w katalogu public/.");
  return k;
}

const KLUCZ = /^[a-f0-9]{32}$/;
export const poprawnyKlucz = (k: string) => KLUCZ.test(k);

function sciezka(klucz: string, katalog: string) {
  if (!poprawnyKlucz(klucz)) throw new Error("Niepoprawny klucz pliku.");
  return path.join(katalog, klucz);
}

export async function zapiszNaDysku(bajty: Uint8Array, katalog = katalogPlikow()): Promise<string> {
  await mkdir(katalog, { recursive: true, mode: 0o700 });
  const klucz = randomBytes(16).toString("hex");
  await writeFile(sciezka(klucz, katalog), bajty, { flag: "wx", mode: 0o600 });
  return klucz;
}

export const czytajZDysku = async (klucz: string, katalog = katalogPlikow()) => readFile(sciezka(klucz, katalog));

export async function usunZDysku(klucz: string, katalog = katalogPlikow()): Promise<void> {
  try { await unlink(sciezka(klucz, katalog)); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
}
