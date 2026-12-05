import "server-only";
import { db } from "@/lib/db";
import { kanalCrmMock, kanalEmailMock, kanalWebhook } from "@/lib/leady/kanaly";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import type { Zaleznosci } from "@/lib/leady/przyjmij";
import { rekomendowanyInstalator } from "@/lib/demo/operacje";
import { odszyfruj } from "@/lib/sekrety";
import type { Kanal } from "@/lib/leady/typy";
import { rozpocznijPrzydzial } from "@/lib/czasReakcji/serwer";

/** Kanał instalatora z jego konfiguracji w panelu (PolaczenieCrm). Brak konfiguracji → e-mail (mock). */
export async function kanalInstalatora(instalatorId: string): Promise<Kanal> {
  const pol = await db().polaczenieCrm.findFirst({ where: { instalatorId, aktywne: true, rodzaj: "webhook" }, orderBy: { zmieniono: "desc" } });
  const url = (pol?.konfiguracja as { url?: string } | null)?.url;
  if (pol && url && pol.sekret) return kanalWebhook({ url, sekret: odszyfruj(pol.sekret) });
  const inst = await db().instalator.findUnique({ where: { id: instalatorId } });
  return kanalEmailMock(inst?.email ?? inst?.nazwa ?? instalatorId);
}

export function zaleznosciProdukcyjne(): Zaleznosci {
  const crm = kanalCrmMock();
  return {
    magazyn: magazynPrisma(),
    przydziel: (woj, powiat, kat) => (woj && powiat ? rekomendowanyInstalator(woj, powiat, kat ?? undefined)?.id ?? null : null),
    kanalyDla: async (inst) => [
      { kanal: crm, cel: "piecomat" },
      inst ? { kanal: await kanalInstalatora(inst), cel: inst } : { kanal: kanalEmailMock("nadzor", "Do ręcznego przydziału"), cel: "nadzor" },
    ],
    kanalPoKanale: async (nazwa, cel) => {
      if (nazwa === "crm:mock") return crm;
      if ((nazwa === "webhook" || nazwa === "email") && cel && cel !== "nadzor") return kanalInstalatora(cel);
      return nazwa === "email" ? kanalEmailMock(cel ?? "nadzor") : null;
    },
    mailAwaryjny: kanalEmailMock("awaria", "AWARIA dostarczenia zapytania"),
    poPrzydziale: rozpocznijPrzydzial,
  };
}
