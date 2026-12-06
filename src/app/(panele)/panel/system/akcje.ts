"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { sprawdzIAlertuj, uruchomKontrole, zapiszUstawieniaSystemu } from "@/lib/system/serwer";
import type { UstawieniaSystemu } from "@/lib/system/ustawienia";

export type Stan = { ok?: string; blad?: string } | undefined;

const liczba = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : Number(String(v).replace(",", ".")));
const wymagana = (v: FormDataEntryValue | null) => liczba(v) ?? NaN;

export async function zapiszUstawienia(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const u: UstawieniaSystemu = {
    linkiCoIleDni: liczba(f.get("linkiCoIleDni")),
    linkiLimitCzasuSek: wymagana(f.get("linkiLimitCzasuSek")),
    linkiNaPrzebieg: wymagana(f.get("linkiNaPrzebieg")),
    cenyMaksWiekDni: liczba(f.get("cenyMaksWiekDni")),
    zumWlaczone: f.get("zumWlaczone") === "on",
    zumCoIleDni: wymagana(f.get("zumCoIleDni")),
    alertEmail: String(f.get("alertEmail") ?? "").trim(),
    kopiaMaksWiekGodz: wymagana(f.get("kopiaMaksWiekGodz")),
    testOdtworzeniaMaksWiekDni: wymagana(f.get("testOdtworzeniaMaksWiekDni")),
    kolejkaMaksWiekMin: wymagana(f.get("kolejkaMaksWiekMin")),
    alertPonowienieGodz: wymagana(f.get("alertPonowienieGodz")),
  };
  const w = await zapiszUstawieniaSystemu(u, s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/system");
  return { ok: "Zapisano. Kontrole działają w zadaniu cyklicznym (co godzinę)." };
}

export async function uruchomTeraz(_: Stan): Promise<Stan> {
  await wymagajRoli("admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const k = await uruchomKontrole({ wymus: true });
  const a = await sprawdzIAlertuj();
  revalidatePath("/panel/system");
  revalidatePath("/panel/do-weryfikacji");
  const opis = Object.entries(k).map(([n, v]) => `${n}: ${typeof v === "string" ? v : "wykonano"}`).join(", ");
  return { ok: `Kontrole – ${opis}. Alarmy: ${a.alarmy.length ? a.alarmy.join(", ") : "brak"}.` };
}
