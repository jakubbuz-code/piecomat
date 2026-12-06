import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";
import { adresPrywatny } from "@/lib/leady/bezpiecznyUrl";
import type { KlientHttp, WynikHttp } from "./kontrole";

/**
 * Prawdziwy adapter HTTP do sprawdzania linków producentów. Tylko http/https, bez adresów prywatnych (SSRF),
 * przekierowania sprawdzane ręcznie (maks. 5), treść odpowiedzi nie jest pobierana (HEAD; GET przerywany po nagłówkach).
 *
 * Ochrona przed DNS rebinding: nazwa jest rozwiązywana raz, adresy sprawdzane, a połączenie idzie dokładnie na
 * sprawdzony adres IP (własny `lookup` w http/https.request) – drugie zapytanie DNS nie może podmienić celu.
 * ALLOW_PRIVATE_WEBHOOKS NIE wyłącza tej ochrony (dotyczy tylko webhooków w środowisku deweloperskim).
 */
const MAKS_PRZEKIEROWAN = 5;
const AGENT = "Piecomat-kontrola-linkow/1.0";

/** Sprawdzony cel połączenia: adres IP, z którym łączymy się dla danej nazwy hosta. */
export interface CelPolaczenia { adres: string; rodzina: 4 | 6 }

/** Pojedyncze żądanie bez podążania za przekierowaniami – połączenie z podanym (sprawdzonym) adresem IP. */
export type Pobierz = (url: URL, o: { metoda: "HEAD" | "GET"; cel: CelPolaczenia; sygnal: AbortSignal }) => Promise<{ status: number; location: string | null }>;

async function sprawdzAdres(url: URL, szukaj: typeof lookup): Promise<{ zakaz: string } | { cel: CelPolaczenia }> {
  if (url.protocol !== "https:" && url.protocol !== "http:") return { zakaz: "dozwolone tylko http i https" };
  if (url.username || url.password) return { zakaz: "adres z loginem lub hasłem" };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const ip = isIP(host);
  if (ip) return adresPrywatny(host) ? { zakaz: "adres w sieci prywatnej" } : { cel: { adres: host, rodzina: ip as 4 | 6 } };
  const adresy = await szukaj(host, { all: true });
  if (adresy.length === 0) throw Object.assign(new Error("dns"), { code: "ENOTFOUND" });
  if (adresy.some((a) => adresPrywatny(a.address))) return { zakaz: "adres w sieci prywatnej" };
  const a = adresy[0];
  return { cel: { adres: a.address, rodzina: a.family === 6 ? 6 : 4 } };
}

/** Domyślne pobieranie: node:http/https z lookup zwracającym wyłącznie sprawdzony adres (SNI i Host – z nazwy). */
export const pobierzPrzypiete: Pobierz = (url, o) => new Promise((ok, blad) => {
  const przypiety: LookupFunction = (_host, opcje, cb) => {
    if ((opcje as { all?: boolean }).all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [{ address: o.cel.adres, family: o.cel.rodzina }]);
    else cb(null, o.cel.adres, o.cel.rodzina);
  };
  const modul = url.protocol === "https:" ? https : http;
  const req = modul.request(url, { method: o.metoda, lookup: przypiety, signal: o.sygnal, headers: { "user-agent": AGENT, accept: "*/*" }, agent: false }, (r) => {
    ok({ status: r.statusCode ?? 0, location: typeof r.headers.location === "string" ? r.headers.location : null });
    r.destroy();
  });
  req.on("error", blad);
  req.end();
});

function rodzajBledu(e: unknown): WynikHttp["blad"] {
  const kod = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code ?? "";
  const nazwa = (e as Error)?.name ?? "";
  if (nazwa === "TimeoutError" || nazwa === "AbortError" || kod === "ABORT_ERR") return "limit_czasu";
  if (kod === "ENOTFOUND" || kod === "EAI_AGAIN") return "dns";
  if (kod.startsWith("ECONN") || kod.startsWith("UND_ERR") || kod === "EPIPE" || kod === "EHOSTUNREACH" || kod === "ETIMEDOUT" || kod.startsWith("ERR_TLS") || kod.includes("CERT")) return "polaczenie";
  return "inny";
}

export function klientHttp(szukaj: typeof lookup = lookup, pobierz: Pobierz = pobierzPrzypiete): KlientHttp {
  return {
    async zadanie(metoda, adres, limitMs) {
      const sygnal = AbortSignal.timeout(limitMs);
      let url: URL;
      try { url = new URL(adres); } catch { return { status: null, blad: "adres", opisBledu: "niepoprawny adres" }; }
      try {
        for (let i = 0; i <= MAKS_PRZEKIEROWAN; i++) {
          const s = await sprawdzAdres(url, szukaj);
          if ("zakaz" in s) return { status: null, blad: "adres", opisBledu: s.zakaz };
          const r = await pobierz(url, { metoda, cel: s.cel, sygnal });
          if (r.status >= 300 && r.status < 400 && r.location) { url = new URL(r.location, url); continue; }
          return { status: r.status, blad: null };
        }
        return { status: null, blad: "inny", opisBledu: "zbyt wiele przekierowań" };
      } catch (e) {
        return { status: null, blad: rodzajBledu(e) };
      }
    },
  };
}
