import "server-only";
import { db } from "@/lib/db";
import { adresStrony } from "@/lib/email/serwer";
import { tokenStrefy } from "./token";
import { zapytanieZTokenu } from "@/lib/pliki/token";

/** Link do strefy klienta z aktualną wersją tokenu zapytania (anonimizacja podbija wersję i unieważnia stare linki). */
export async function linkStrefy(zapytanieId: string): Promise<string> {
  const z = await db().zapytanie.findUnique({ where: { id: zapytanieId }, select: { wersjaTokenuStrefy: true } });
  return `${adresStrony()}/strefa-klienta/${await tokenStrefy(zapytanieId, z?.wersjaTokenuStrefy ?? 0)}`;
}

/**
 * Ścieżka strefy klienta z tokenu do zdjęć (strona „Dziękujemy” ma go w adresie): pozwala klientowi bez e-maila
 * wejść do swojej strefy (AUD-023/031). Nieważny token albo zanonimizowane zapytanie → null (brak linku).
 */
export async function sciezkaStrefyZTokenuZdjec(t: string | null): Promise<string | null> {
  const zid = await zapytanieZTokenu(t);
  if (!zid) return null;
  const z = await db().zapytanie.findUnique({ where: { id: zid }, select: { wersjaTokenuStrefy: true, zanonimizowano: true } });
  if (!z || z.zanonimizowano) return null;
  return `/strefa-klienta/${await tokenStrefy(zid, z.wersjaTokenuStrefy)}`;
}
