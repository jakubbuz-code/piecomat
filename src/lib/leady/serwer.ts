import "server-only";
import { db } from "@/lib/db";
import { kanalCrmMock, kanalEmailMock, kanalWebhook } from "@/lib/leady/kanaly";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import type { Zaleznosci } from "@/lib/leady/przyjmij";
import { kolejkaZBazy } from "@/lib/przydzialy/serwer";
import { odszyfruj } from "@/lib/sekrety";
import { rozwiazAdresWebhooka } from "@/lib/leady/bezpiecznyUrl";
import type { Kanal } from "@/lib/leady/typy";
import { rozpocznijPrzydzial } from "@/lib/czasReakcji/serwer";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { awariaDostarczenia, noweZapytanieInstalatora } from "@/lib/email/szablony";

/**
 * Kanał e-mail przez skrzynkę nadawczą (atrapa do czasu wyboru dostawcy). Treść minimalna – bez danych kontaktowych klienta.
 * Bez adresu odbiorcy (np. brak EMAIL_AWARYJNY) zostaje dotychczasowa atrapa w pamięci.
 */
function kanalEmail(adres: string | null | undefined, rodzaj: "instalator" | "nadzor" | "awaria", instalatorId?: string): Kanal {
  if (!adres) return kanalEmailMock(instalatorId ?? rodzaj, rodzaj === "awaria" ? "AWARIA dostarczenia zapytania" : "Nowe zapytanie Piecomat");
  return {
    nazwa: "email",
    wyslij: async (lead, { cel }) => {
      const start = performance.now();
      const panel = `${adresStrony()}${rodzaj === "instalator" ? "/instalator/zapytania/" : "/panel/zapytania/"}${lead.numer}`;
      const tresc = rodzaj === "awaria"
        ? awariaDostarczenia({ numer: lead.numer, cel, linkPanelu: panel })
        : noweZapytanieInstalatora({ numer: lead.numer, kategoria: lead.zestaw?.kategoria ?? null, wojewodztwo: lead.lokalizacja.wojewodztwo, powiat: lead.lokalizacja.powiat, terminPrzyjecia: null, linkPanelu: panel });
      try {
        const w = await wyslijEmail({ ...tresc, do: adres, instalatorId: instalatorId ?? null });
        return { ok: w.ok, odpowiedz: w.ok ? `e-mail w skrzynce nadawczej (${w.odpowiedz})` : w.odpowiedz, czasMs: Math.round(performance.now() - start) };
      } catch (e) {
        return { ok: false, odpowiedz: e instanceof Error ? e.message : String(e), czasMs: Math.round(performance.now() - start) };
      }
    },
  };
}

/** Kanał instalatora z jego konfiguracji w panelu (PolaczenieCrm). Brak konfiguracji → e-mail (skrzynka nadawcza). */
export async function kanalInstalatora(instalatorId: string): Promise<Kanal> {
  const pol = await db().polaczenieCrm.findFirst({ where: { instalatorId, aktywne: true, rodzaj: "webhook" }, orderBy: { zmieniono: "desc" } });
  const url = (pol?.konfiguracja as { url?: string } | null)?.url;
  if (pol && url && pol.sekret) return kanalWebhook({ url, sekret: odszyfruj(pol.sekret), rozwiazAdres: rozwiazAdresWebhooka });
  const inst = await db().instalator.findUnique({ where: { id: instalatorId } });
  return kanalEmail(inst?.email, "instalator", instalatorId);
}

export function zaleznosciProdukcyjne(): Zaleznosci {
  const crm = kanalCrmMock();
  return {
    magazyn: magazynPrisma(),
    przydziel: async (woj, powiat, kat) => (await kolejkaZBazy(woj, powiat, kat))[0] ?? null,
    kanalyDla: async (inst) => [
      { kanal: crm, cel: "piecomat" },
      inst ? { kanal: await kanalInstalatora(inst), cel: inst } : { kanal: kanalEmail(process.env.EMAIL_AWARYJNY, "nadzor"), cel: "nadzor" },
    ],
    kanalPoKanale: async (nazwa, cel) => {
      if (nazwa === "crm:mock") return crm;
      if ((nazwa === "webhook" || nazwa === "email") && cel && cel !== "nadzor") return kanalInstalatora(cel);
      return nazwa === "email" ? kanalEmail(process.env.EMAIL_AWARYJNY, "nadzor") : null;
    },
    mailAwaryjny: kanalEmail(process.env.EMAIL_AWARYJNY, "awaria"),
    poPrzydziale: rozpocznijPrzydzial,
  };
}
