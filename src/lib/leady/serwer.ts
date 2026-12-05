import "server-only";
import { kanalCrmMock, kanalEmailMock, kanalWebhook } from "@/lib/leady/kanaly";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import type { Zaleznosci } from "@/lib/leady/przyjmij";
import { instalator, rekomendowanyInstalator } from "@/lib/demo/operacje";
import type { Kanal } from "@/lib/leady/typy";

/**
 * Zależności produkcyjne przyjmowania zapytań.
 * Faza B (etap 7): kanał instalatora = webhook z env (WEBHOOK_TEST_URL/SECRET) albo e-mail (mock).
 * Konfiguracja łączników per instalator z tabeli PolaczenieCrm – w kolejnym kroku.
 */
export function zaleznosciProdukcyjne(): Zaleznosci {
  const crm = kanalCrmMock();
  const webhookUrl = process.env.WEBHOOK_TEST_URL;
  const webhook = webhookUrl ? kanalWebhook({ url: webhookUrl, sekret: process.env.WEBHOOK_TEST_SECRET ?? "" }) : null;
  const kanalInstalatora = (id: string): Kanal => webhook ?? kanalEmailMock(instalator(id)?.nazwa ?? id);
  return {
    magazyn: magazynPrisma(),
    przydziel: (woj, powiat, kat) => (woj && powiat ? rekomendowanyInstalator(woj, powiat, kat ?? undefined)?.id ?? null : null),
    kanalyDla: (inst) => [
      { kanal: crm, cel: "piecomat" },
      inst ? { kanal: kanalInstalatora(inst), cel: inst } : { kanal: kanalEmailMock("nadzor", "Do ręcznego przydziału"), cel: "nadzor" },
    ],
    kanalPoKanale: (nazwa, cel) => (nazwa === "crm:mock" ? crm : nazwa === "webhook" ? webhook : nazwa === "email" ? kanalEmailMock(cel ?? "nadzor") : null),
    mailAwaryjny: kanalEmailMock("awaria", "AWARIA dostarczenia zapytania"),
  };
}
