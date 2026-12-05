import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { adresPrywatny } from "@/lib/leady/bezpiecznyUrl";
import type { KlientHttp, WynikHttp } from "./kontrole";

/**
 * Prawdziwy adapter HTTP do sprawdzania linków producentów. Tylko http/https, bez adresów prywatnych (SSRF),
 * przekierowania sprawdzane ręcznie (maks. 5), treść odpowiedzi nie jest pobierana (HEAD; GET przerywany po nagłówkach).
 */
const MAKS_PRZEKIEROWAN = 5;
const AGENT = "Piecomat-kontrola-linkow/1.0";

async function adresDozwolony(url: URL, szukaj: typeof lookup): Promise<string | null> {
  if (url.protocol !== "https:" && url.protocol !== "http:") return "dozwolone tylko http i https";
  if (url.username || url.password) return "adres z loginem lub hasłem";
  if (process.env.ALLOW_PRIVATE_WEBHOOKS === "true") return null;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return adresPrywatny(host) ? "adres w sieci prywatnej" : null;
  const adresy = await szukaj(host, { all: true });
  if (adresy.length === 0) throw Object.assign(new Error("dns"), { code: "ENOTFOUND" });
  return adresy.some((a) => adresPrywatny(a.address)) ? "adres w sieci prywatnej" : null;
}

function rodzajBledu(e: unknown): WynikHttp["blad"] {
  const kod = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code ?? "";
  const nazwa = (e as Error)?.name ?? "";
  if (nazwa === "TimeoutError" || nazwa === "AbortError") return "limit_czasu";
  if (kod === "ENOTFOUND" || kod === "EAI_AGAIN") return "dns";
  if (kod.startsWith("ECONN") || kod.startsWith("UND_ERR") || kod === "EPIPE") return "polaczenie";
  return "inny";
}

export function klientHttp(szukaj: typeof lookup = lookup, pobierz: typeof fetch = fetch): KlientHttp {
  return {
    async zadanie(metoda, adres, limitMs) {
      const sygnal = AbortSignal.timeout(limitMs);
      let url: URL;
      try { url = new URL(adres); } catch { return { status: null, blad: "adres", opisBledu: "niepoprawny adres" }; }
      try {
        for (let i = 0; i <= MAKS_PRZEKIEROWAN; i++) {
          const zakaz = await adresDozwolony(url, szukaj);
          if (zakaz) return { status: null, blad: "adres", opisBledu: zakaz };
          const r = await pobierz(url, { method: metoda, redirect: "manual", signal: sygnal, headers: { "user-agent": AGENT, accept: "*/*" } });
          await r.body?.cancel().catch(() => {});
          const cel = r.headers.get("location");
          if (r.status >= 300 && r.status < 400 && cel) { url = new URL(cel, url); continue; }
          return { status: r.status, blad: null };
        }
        return { status: null, blad: "inny", opisBledu: "zbyt wiele przekierowań" };
      } catch (e) {
        return { status: null, blad: rodzajBledu(e) };
      }
    },
  };
}
