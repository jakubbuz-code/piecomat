import "server-only";
import { db } from "@/lib/db";
import { adresStrony } from "@/lib/email/serwer";
import { tokenStrefy } from "./token";

/** Link do strefy klienta z aktualną wersją tokenu zapytania (anonimizacja podbija wersję i unieważnia stare linki). */
export async function linkStrefy(zapytanieId: string): Promise<string> {
  const z = await db().zapytanie.findUnique({ where: { id: zapytanieId }, select: { wersjaTokenuStrefy: true } });
  return `${adresStrony()}/strefa-klienta/${await tokenStrefy(zapytanieId, z?.wersjaTokenuStrefy ?? 0)}`;
}
