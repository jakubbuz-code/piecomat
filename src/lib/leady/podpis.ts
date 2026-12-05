import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Podpis żądania: nagłówek `X-Piecomat-Signature: t=<unix>,v1=<hex HMAC-SHA256("<t>.<body>")>`.
 * Odbiorca sprawdza podpis i odrzuca żądania starsze niż tolerancja (ochrona przed powtórzeniem).
 */
export function podpisz(sekret: string, body: string, t = Math.floor(Date.now() / 1000)): string {
  const v1 = createHmac("sha256", sekret).update(`${t}.${body}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

export function sprawdzPodpis(sekret: string, body: string, naglowek: string, toleranciaS = 300, teraz = Math.floor(Date.now() / 1000)): boolean {
  const czesci = Object.fromEntries(naglowek.split(",").map((c) => c.split("=", 2) as [string, string]));
  const t = Number(czesci.t);
  if (!Number.isFinite(t) || !czesci.v1 || Math.abs(teraz - t) > toleranciaS) return false;
  const oczekiwany = Buffer.from(podpisz(sekret, body, t).split("v1=")[1], "hex");
  const otrzymany = Buffer.from(czesci.v1, "hex");
  return oczekiwany.length === otrzymany.length && timingSafeEqual(oczekiwany, otrzymany);
}
