import { odszyfruj } from "@/lib/sekrety";
import { sekretOperatoraZeSrodowiska, type OperatorVoip } from "./operator";
import type { UstawieniaCentralki } from "./ustawienia";

/** Limit rozmiaru treści webhooka operatora (zdarzenie to kilkaset bajtów). */
export const MAKS_BAJTOW = 8 * 1024;

export type WynikWeryfikacji = { ok: true; body: string } | { ok: false; status: number; blad: string };

/**
 * Wspólna weryfikacja webhooków operatora połączeń (status połączenia, połączenie przychodzące): moduł włączony,
 * sekret (OPERATOR_POLACZEN_SEKRET ze środowiska albo zaszyfrowany sekret z panelu centralki), limit rozmiaru i podpis
 * HMAC-SHA256 ze znacznikiem czasu (tolerancja 5 min) – sprawdzane przed jakimkolwiek parsowaniem treści.
 */
export async function zweryfikujWebhook(req: Request, u: UstawieniaCentralki, operator: OperatorVoip, env: Record<string, string | undefined> = process.env): Promise<WynikWeryfikacji> {
  const zEnv = sekretOperatoraZeSrodowiska(env);
  if (!u.wlaczony || (!zEnv && !u.sekretWebhooka)) return { ok: false, status: 503, blad: "webhook centralki nieaktywny" };
  const dl = Number(req.headers.get("content-length") ?? "0");
  if (dl > MAKS_BAJTOW) return { ok: false, status: 413, blad: "za duże żądanie" };
  const body = await req.text();
  if (Buffer.byteLength(body) > MAKS_BAJTOW) return { ok: false, status: 413, blad: "za duże żądanie" };
  let sekret = zEnv;
  if (!sekret) {
    try { sekret = odszyfruj(u.sekretWebhooka!); } catch { return { ok: false, status: 503, blad: "błąd konfiguracji" }; }
  }
  if (!operator.sprawdzWebhook(sekret, body, req.headers)) return { ok: false, status: 401, blad: "niepoprawny podpis" };
  return { ok: true, body };
}
