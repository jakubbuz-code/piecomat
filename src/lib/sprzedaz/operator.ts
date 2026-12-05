import { z } from "zod";
import { podpisz, sprawdzPodpis } from "@/lib/leady/podpis";
import { atrapaPlatnosciDozwolona, type Srodowisko } from "@/lib/portfel/tryb";

/**
 * Operator płatności klientów (sekcja 14). Dostawca do wyboru – na start WYŁĄCZNIE atrapa w trybie testowym
 * (DEMO_MODE=true albo PLATNOSCI_TRYB=test), jak w portfelu instalatora. Płatności produkcyjne są poza zakresem.
 *
 * Powiadomienie operatora (webhook) w formacie atrapy: JSON { id, typ, platnoscId, kwotaGrosze, zewnetrzneId? },
 * nagłówek `X-Piecomat-Signature: t=<unix>,v1=<HMAC-SHA256("<t>.<body>")>` z sekretem PLATNOSCI_WEBHOOK_SEKRET.
 * Prawdziwy operator dostanie własny adapter (format i podpis według jego dokumentacji).
 */
export interface ZdarzenieOperatora {
  id: string;
  typ: "platnosc.oplacona" | "platnosc.anulowana";
  platnoscId: string;
  kwotaGrosze: number;
  zewnetrzneId: string | null;
}

export interface OperatorPlatnosciKlienta {
  nazwa: string;
  testowy: boolean;
  /** Rejestracja płatności u operatora → adres, pod który kierujemy klienta. */
  utworzPlatnosc(p: { platnoscId: string; kwotaGrosze: number; opis: string; adresPowrotu: string }): Promise<{ adres: string; zewnetrzneId: string | null }>;
  /** Weryfikacja podpisu i odczyt powiadomienia. */
  odczytajPowiadomienie(body: string, podpis: string | null, sekret: string): { ok: true; zdarzenie: ZdarzenieOperatora } | { ok: false; blad: string };
}

const schematZdarzenia = z.object({
  id: z.string().min(1).max(100),
  typ: z.enum(["platnosc.oplacona", "platnosc.anulowana"]),
  platnoscId: z.string().min(1).max(60),
  kwotaGrosze: z.number().int().positive(),
  zewnetrzneId: z.string().max(100).nullish().transform((v) => v ?? null),
});

export const atrapaOperatoraKlienta: OperatorPlatnosciKlienta = {
  nazwa: "atrapa",
  testowy: true,
  async utworzPlatnosc(p) {
    return { adres: `${p.adresPowrotu}?p=${encodeURIComponent(p.platnoscId)}`, zewnetrzneId: `atrapa-${p.platnoscId}` };
  },
  odczytajPowiadomienie(body, podpis, sekret) {
    if (!podpis || !sprawdzPodpis(sekret, body, podpis)) return { ok: false, blad: "nieprawidłowy podpis" };
    let json: unknown;
    try { json = JSON.parse(body); } catch { return { ok: false, blad: "niepoprawny JSON" }; }
    const r = schematZdarzenia.safeParse(json);
    return r.success ? { ok: true, zdarzenie: r.data } : { ok: false, blad: "niepoprawne dane powiadomienia" };
  },
};

/** null = brak operatora (płatność niedostępna). */
export function operatorPlatnosciKlienta(env: Srodowisko = process.env): OperatorPlatnosciKlienta | null {
  return atrapaPlatnosciDozwolona(env) ? atrapaOperatoraKlienta : null;
}

/** Sekret podpisu powiadomień; brak = webhook wyłączony (503). */
export const sekretWebhooka = (env: Srodowisko = process.env) => env.PLATNOSCI_WEBHOOK_SEKRET?.trim() || null;

/** Powiadomienie w formacie atrapy z podpisem – do testów i symulacji operatora. */
export function podpisanePowiadomienie(sekret: string, z: ZdarzenieOperatora, t?: number) {
  const body = JSON.stringify(z);
  return { body, podpis: podpisz(sekret, body, t) };
}
