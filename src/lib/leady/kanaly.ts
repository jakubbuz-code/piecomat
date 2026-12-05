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

/**
 * Webhook instalatora: POST JSON z podpisem HMAC i kluczem idempotencji. Limit czasu 4 s (kryterium < 5 s).
 * Bez podążania za przekierowaniami (SSRF); `sprawdzUrl` – ponowna kontrola adresu (DNS) tuż przed wysyłką.
 */
export function kanalWebhook(cfg: { url: string; sekret: string; limitMs?: number; sprawdzUrl?: (url: string) => Promise<string | null>; test?: boolean }): Kanal {
  return {
    nazwa: "webhook",
    wyslij: (lead: LeadV1, { kluczIdempotencji }) =>
      zmierz(async () => {
        const bladUrl = cfg.sprawdzUrl ? await cfg.sprawdzUrl(cfg.url) : null;
        if (bladUrl) return { ok: false, odpowiedz: `adres odrzucony: ${bladUrl}` };
        const body = JSON.stringify(lead);
        const res = await fetch(cfg.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": "Piecomat-Webhook/1",
            "x-piecomat-signature": podpisz(cfg.sekret, body),
            "x-piecomat-idempotency-key": kluczIdempotencji,
            ...(cfg.test ? { "x-piecomat-test": "tak" } : {}),
          },
          body,
          redirect: "manual",
          signal: AbortSignal.timeout(cfg.limitMs ?? 4000),
        });
        if (res.status >= 300 && res.status < 400) return { ok: false, odpowiedz: `HTTP ${res.status} (przekierowania nie są obsługiwane)` };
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
