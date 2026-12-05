"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { normalizujPowiat, regionyInstalatora, zapiszStawki } from "@/lib/cenniki/serwer";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const POWIAT = /^[\p{L} .-]{2,60}$/u;

/**
 * Instalator zapisuje wyłącznie własne stawki: identyfikator firmy pochodzi z sesji, nigdy z formularza.
 * Województwo i powiat muszą należeć do jego obszaru działania (obszary + przydziały).
 */
export async function zapiszMojCennik(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("instalator", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const instalatorId = s.instalatorId;
  if (!instalatorId) return { blad: "Konto nie jest przypisane do firmy instalatorskiej." };
  const wojewodztwoId = String(f.get("wojewodztwoId") ?? "") || null;
  const powiat = normalizujPowiat(String(f.get("powiat") ?? ""));
  if (powiat && !wojewodztwoId) return { blad: "Powiat wymaga województwa." };
  if (wojewodztwoId) {
    const r = (await regionyInstalatora(instalatorId)).find((x) => x.wojewodztwoId === wojewodztwoId);
    if (!r) return { blad: "To województwo nie należy do Twojego obszaru działania." };
    if (powiat && !POWIAT.test(powiat)) return { blad: "Nazwa powiatu: same litery, spacje i myślniki." };
    if (powiat && !r.calosc && !r.powiaty.includes(powiat)) return { blad: "Ten powiat nie należy do Twojego obszaru działania." };
  }
  const wpisane = Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith("k_")).map(([k, v]) => [k.slice(2), String(v)]));
  const w = await zapiszStawki({ instalatorId, wojewodztwoId, powiat }, wpisane, { email: s.email, uid: s.uid });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/instalator/cennik");
  return { ok: w.zmienione ? `Zapisano zmiany: ${w.zmienione}.` : "Brak zmian do zapisania." };
}
