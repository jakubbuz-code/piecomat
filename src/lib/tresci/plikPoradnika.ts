import "server-only";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { katalogPlikow } from "@/lib/pliki/katalog";
import { pdfPoradnika } from "@/lib/pdf/poradnik";
import { poradnikPdf, type Poradnik } from "./poradniki";

export interface PlikPoradnika { sciezka: string; zrodlo: "plik" | "mdx"; dataAktualizacji: string | null }

const data = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

/**
 * Plik PDF poradnika do wysyłki e-mailem: PORADNIK_PDF (gotowy plik od właściciela) ma pierwszeństwo,
 * w przeciwnym razie PDF generowany z poradnika MDX oznaczonego `pdf: tak` (wersja = skrót treści, generowany raz).
 */
export async function plikPoradnika(env: Record<string, string | undefined> = process.env, p: Poradnik | null = poradnikPdf()): Promise<PlikPoradnika | null> {
  if (env.PORADNIK_PDF && existsSync(env.PORADNIK_PDF)) return { sciezka: env.PORADNIK_PDF, zrodlo: "plik", dataAktualizacji: null };
  if (!p) return null;
  const skrot = createHash("sha256").update(p.zrodlo).digest("hex").slice(0, 12);
  const katalog = path.join(katalogPlikow(env), "poradniki");
  const sciezka = path.join(katalog, `${p.slug}-${skrot}.pdf`);
  if (!existsSync(sciezka)) {
    await mkdir(katalog, { recursive: true, mode: 0o700 });
    await writeFile(sciezka, await pdfPoradnika(p), { mode: 0o600 });
  }
  return { sciezka, zrodlo: "mdx", dataAktualizacji: data(p.aktualizacja) };
}
