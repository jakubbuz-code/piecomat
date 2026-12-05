import { podpisz } from "@/lib/leady/podpis";
import type { Kanal, LeadV1, WynikKanalu } from "@/lib/leady/typy";

const zmierz = async (f: () => Promise<{ ok: boolean; odpowiedz: string }>): Promise<WynikKanalu> => {
  const start = performance.now();
  try {
    const w = await f();
    return { ...w, czasMs: Math.round(performance.now() - start) };
  } catch (e) {
    return { ok: false, odpowiedz: e instanceof Error ? e.message : String(e), czasMs: Math.round(performance.now() - start) };
  }
};

/** Webhook instalatora: POST JSON z podpisem HMAC i kluczem idempotencji. Limit czasu 4 s (kryterium < 5 s). */
export function kanalWebhook(cfg: { url: string; sekret: string; limitMs?: number }): Kanal {
  return {
    nazwa: "webhook",
    wyslij: (lead: LeadV1, { kluczIdempotencji }) =>
      zmierz(async () => {
        const body = JSON.stringify(lead);
        const res = await fetch(cfg.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": "Piecomat-Webhook/1",
            "x-piecomat-signature": podpisz(cfg.sekret, body),
            "x-piecomat-idempotency-key": kluczIdempotencji,
          },
          body,
          signal: AbortSignal.timeout(cfg.limitMs ?? 4000),
        });
        return { ok: res.ok, odpowiedz: `HTTP ${res.status}` };
      }),
  };
}

/** Mock CRM: zapisuje leady w pamięci. Prawdziwe łączniki (Pipedrive, HubSpot…) implementują ten sam interfejs. */
export const odebraneCrmMock: { klucz: string; lead: LeadV1 }[] = [];
export function kanalCrmMock(opcje: { awaria?: boolean } = {}): Kanal {
  return {
    nazwa: "crm:mock",
    wyslij: (lead, { kluczIdempotencji }) =>
      zmierz(async () => {
        if (opcje.awaria) throw new Error("CRM mock: symulowana awaria");
        if (!odebraneCrmMock.some((x) => x.klucz === kluczIdempotencji)) odebraneCrmMock.push({ klucz: kluczIdempotencji, lead });
        return { ok: true, odpowiedz: "przyjęto (mock)" };
      }),
  };
}

/** Mock e-mail (dostawca do wyboru). Używany jako kanał instalatora i jako mail awaryjny. */
export const wyslaneEmaileMock: { do: string; temat: string; numer: string }[] = [];
export function kanalEmailMock(adres: string, temat = "Nowe zapytanie Piecomat"): Kanal {
  return {
    nazwa: "email",
    wyslij: (lead) =>
      zmierz(async () => {
        wyslaneEmaileMock.push({ do: adres, temat: `${temat} ${lead.numer}`, numer: lead.numer });
        return { ok: true, odpowiedz: `wysłano do ${adres} (mock)` };
      }),
  };
}
