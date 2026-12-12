import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { podpisz } from "@/lib/leady/podpis";
import type { Kanal, KanalZdarzen, KomunikatLeada, WynikKanalu, ZdarzenieCrmV1 } from "@/lib/leady/typy";

const zmierz = async (f: () => Promise<{ ok: boolean; odpowiedz: string }>): Promise<WynikKanalu> => {
  const start = performance.now();
  try {
    const w = await f();
    return { ...w, czasMs: Math.round(performance.now() - start) };
  } catch (e) {
    return { ok: false, odpowiedz: e instanceof Error ? e.message : String(e), czasMs: Math.round(performance.now() - start) };
  }
};

export type AdresPrzypiety = { ok: true; adres: string; rodzina: 4 | 6 } | { ok: false; blad: string };

/** Funkcja lookup zwracająca zawsze sprawdzony wcześniej adres (bez drugiego zapytania DNS – ochrona przed DNS rebinding). */
export function lookupPrzypiety(adres: string, rodzina: 4 | 6): LookupFunction {
  return ((_host: string, opcje: { all?: boolean }, cb: (...a: unknown[]) => void) => {
    if (opcje?.all) cb(null, [{ address: adres, family: rodzina }]);
    else cb(null, adres, rodzina);
  }) as unknown as LookupFunction;
}

/** POST bez podążania za przekierowaniami; połączenie z przypiętym adresem IP (nagłówek Host i SNI – z nazwy z URL). */
function wyslijPost(url: URL, naglowki: Record<string, string>, body: string, limitMs: number, przypiety: { adres: string; rodzina: 4 | 6 } | null): Promise<number> {
  const modul = url.protocol === "https:" ? https : http;
  return new Promise((ok, blad) => {
    const req = modul.request(url, {
      method: "POST",
      headers: { ...naglowki, "content-length": String(Buffer.byteLength(body)) },
      agent: false, // bez współdzielonej puli połączeń (połączenie zawsze z przypiętym adresem)
      lookup: przypiety ? lookupPrzypiety(przypiety.adres, przypiety.rodzina) : undefined,
      signal: AbortSignal.timeout(limitMs),
    }, (res) => {
      res.resume();
      ok(res.statusCode ?? 0);
    });
    req.on("error", (e) => blad(e.name === "AbortError" || e.name === "TimeoutError" ? new Error(`przekroczono limit czasu ${limitMs} ms`) : e));
    req.end(body);
  });
}

/**
 * Webhook instalatora: POST JSON z podpisem HMAC i kluczem idempotencji. Limit czasu 4 s (kryterium < 5 s).
 * Ochrona SSRF: bez podążania za przekierowaniami; `rozwiazAdres` sprawdza adres (DNS) tuż przed wysyłką i zwraca IP,
 * z którym łączymy się bezpośrednio (przypięte) – drugie zapytanie DNS (rebinding) nie ma wpływu.
 */
export function kanalWebhook(cfg: { url: string; sekret: string; limitMs?: number; rozwiazAdres?: (url: string) => Promise<AdresPrzypiety>; test?: boolean }): Kanal {
  return {
    nazwa: "webhook",
    wyslij: (lead: KomunikatLeada, { kluczIdempotencji }) =>
      zmierz(async () => {
        const r = cfg.rozwiazAdres ? await cfg.rozwiazAdres(cfg.url) : null;
        if (r && !r.ok) return { ok: false, odpowiedz: `adres odrzucony: ${r.blad}` };
        const body = JSON.stringify(lead);
        const status = await wyslijPost(new URL(cfg.url), {
          "content-type": "application/json",
          "user-agent": "Piecomat-Webhook/1",
          "x-piecomat-signature": podpisz(cfg.sekret, body),
          "x-piecomat-idempotency-key": kluczIdempotencji,
          // Faza dostarczenia: „zapytanie.przydzielone” (podgląd bez kontaktu) albo „zapytanie.przyjete” (pełny lead).
          "x-piecomat-event": lead.zdarzenie ?? "zapytanie.przyjete",
          ...(cfg.test ? { "x-piecomat-test": "tak" } : {}),
        }, body, cfg.limitMs ?? 4000, r && r.ok ? { adres: r.adres, rodzina: r.rodzina } : null);
        if (status >= 300 && status < 400) return { ok: false, odpowiedz: `HTTP ${status} (przekierowania nie są obsługiwane)` };
        return { ok: status >= 200 && status < 300, odpowiedz: `HTTP ${status}` };
      }),
  };
}

/** Mock CRM: zapisuje leady w pamięci. Prawdziwe łączniki (Pipedrive, HubSpot…) implementują ten sam interfejs. */
export const odebraneCrmMock: { klucz: string; lead: KomunikatLeada }[] = [];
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

/** Mock CRM dla zdarzeń zamówień (etap 15): zapis w pamięci, idempotentny po kluczu. */
export const odebraneZdarzeniaCrmMock: { klucz: string; zdarzenie: ZdarzenieCrmV1 }[] = [];
export function kanalZdarzenCrmMock(opcje: { awaria?: boolean } = {}): KanalZdarzen {
  return {
    nazwa: "crm:mock",
    wyslij: (zdarzenie, { kluczIdempotencji }) =>
      zmierz(async () => {
        if (opcje.awaria) throw new Error("CRM mock: symulowana awaria");
        if (!odebraneZdarzeniaCrmMock.some((x) => x.klucz === kluczIdempotencji)) odebraneZdarzeniaCrmMock.push({ klucz: kluczIdempotencji, zdarzenie });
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
