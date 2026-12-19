import { createHash, randomUUID } from "node:crypto";
import { podpisz, sprawdzPodpis } from "@/lib/leady/podpis";

/**
 * Adapter operatora telefonii VoIP (15j). Dostawca nie jest wybrany – jedyną implementacją jest atrapa,
 * która niczego nie wysyła i z nikim się nie łączy. Po wyborze dostawcy: nowa implementacja tego interfejsu
 * (połączenie „click-to-call”, numery pośredniczące, podpis webhooka według dokumentacji operatora).
 */
export interface ZleceniePolaczenia {
  /** Numer instalatora (operator dzwoni najpierw do niego, potem łączy z klientem). */
  numerInstalatora: string;
  /** Numer klienta – przekazywany tylko operatorowi, nie trafia do logów. */
  numerKlienta: string;
  /** Komunikat o nagrywaniu odtwarzany obu stronom; null = rozmowa nienagrywana. */
  komunikatNagrywania: string | null;
  /** Identyfikator po naszej stronie (do korelacji w webhooku). */
  idKorelacji: string;
}

export interface OperatorVoip {
  nazwa: string;
  /** true = żadne połączenie nie jest naprawdę wykonywane (tryb budowy). */
  atrapa: boolean;
  polacz(z: ZleceniePolaczenia): Promise<{ zewnetrzneId: string }>;
  przydzielNumer(zapytanieId: string): Promise<{ numer: string }>;
  zwolnijNumer(numer: string): Promise<void>;
  /** Sprawdzenie podpisu webhooka statusu połączenia. */
  sprawdzWebhook(sekret: string, body: string, naglowki: { get(n: string): string | null }): boolean;
}

export const NAGLOWEK_PODPISU = "x-piecomat-signature";

/**
 * Atrapa operatora: identyfikatory połączeń losowe z prefiksem „atrapa-”, numery pośredniczące w formacie
 * +48 000 XXX XXX (prefiks 000 nie istnieje w polskim planie numeracji – nie da się na niego zadzwonić).
 * Webhook podpisany jak nasze webhooki dla instalatorów (HMAC-SHA256, znacznik czasu, tolerancja 5 min).
 */
export const atrapaOperatora: OperatorVoip = {
  nazwa: "atrapa",
  atrapa: true,
  polacz: async () => ({ zewnetrzneId: `atrapa-${randomUUID()}` }),
  przydzielNumer: async (zapytanieId) => {
    const h = createHash("sha256").update(zapytanieId).digest();
    const cyfry = String(h.readUInt32BE(0) % 1_000_000).padStart(6, "0");
    return { numer: `+48000${cyfry}` };
  },
  zwolnijNumer: async () => {},
  sprawdzWebhook: (sekret, body, naglowki) => sprawdzPodpis(sekret, body, naglowki.get(NAGLOWEK_PODPISU) ?? ""),
};

/** Podpis webhooka w formacie atrapy (do testów i symulacji). */
export const podpiszWebhookAtrapy = (sekret: string, body: string, t?: number) => podpisz(sekret, body, t);

export function operatorVoip(env: Record<string, string | undefined> = process.env): OperatorVoip {
  if (env.VOIP_OPERATOR && env.VOIP_OPERATOR !== "atrapa") console.warn(`VOIP_OPERATOR=${env.VOIP_OPERATOR}: brak adaptera, używam atrapy.`);
  return atrapaOperatora;
}

/** Numer do wyświetlenia: +48000123456 → „+48 000 123 456”. */
export const formatNumeru = (n: string) => n.replace(/^\+48(\d{3})(\d{3})(\d{3})$/, "+48 $1 $2 $3");
