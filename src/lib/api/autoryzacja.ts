import "server-only";
import { db } from "@/lib/db";
import { porownajSkrot, prefiksKlucza } from "@/lib/sekrety";

/** Uwierzytelnienie instalatora kluczem API (Authorization: Bearer pcm_<prefiks>_<sekret>); tylko aktywna firma. */
export async function instalatorZKlucza(req: Request): Promise<string | null> {
  const jawny = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const prefiks = prefiksKlucza(jawny);
  if (!prefiks) return null;
  const k = await db().kluczApi.findUnique({ where: { prefiks }, include: { instalator: { select: { statusKonta: true } } } });
  if (!k || k.uniewazniony || !porownajSkrot(jawny, k.skrot)) return null;
  // Firma zawieszona albo odrzucona przez nadzór: klucz przestaje działać od razu (status czytany przy każdym żądaniu).
  if (k.instalator.statusKonta !== "AKTYWNY") return null;
  await db().kluczApi.update({ where: { id: k.id }, data: { ostatnieUzycie: new Date() } });
  return k.instalatorId;
}
