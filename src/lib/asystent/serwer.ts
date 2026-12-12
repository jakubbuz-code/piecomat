import "server-only";
import { poradniki } from "@/lib/tresci/poradniki";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";
import { zbudujBaze } from "./baza";
import { zbudujIndeks } from "./wyszukiwanie";

/** Indeks bazy wiedzy: FAQ i poradniki są stałe, reguły dotacji odświeżamy co kilka minut (zmiany w panelu). */
const WAZNOSC_MS = 5 * 60_000;
let pamiec: { indeks: ReturnType<typeof zbudujIndeks>; kiedy: number } | null = null;

export async function indeksAsystenta(teraz = Date.now()) {
  if (pamiec && teraz - pamiec.kiedy < WAZNOSC_MS) return pamiec.indeks;
  const regula = await regulaDotacjiNaDzien().catch(() => null);
  const indeks = zbudujIndeks(zbudujBaze({ poradniki, regula }));
  pamiec = { indeks, kiedy: teraz };
  return indeks;
}
