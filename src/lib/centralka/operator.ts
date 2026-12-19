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
  /** Numer wyświetlany obu stronom (numer Piecomatu, NUMER_PIECOMATU); null = domyślny numer operatora. */
  numerWyswietlany?: string | null;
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
  /** Usunięcie nagrania u operatora (RODO, okres przechowywania). Błąd nie cofa usunięcia odnośnika w bazie. */
  usunNagranie(url: string): Promise<void>;
}

/**
 * Operator połączeń pomostowych (pomysł Kuby): ten sam adapter co centralka 15j – połączenie z panelu dzwoni najpierw
 * do instalatora, po odebraniu łączy z klientem; numer wyświetlany = numer Piecomatu; webhooki statusu (zestawiono,
 * nieodebrane, zakończono + czas i URL nagrania) i połączenia przychodzące (klient oddzwania na numer Piecomatu).
 */
export type OperatorPolaczen = OperatorVoip;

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
  usunNagranie: async () => {},
  sprawdzWebhook: (sekret, body, naglowki) => sprawdzPodpis(sekret, body, naglowki.get(NAGLOWEK_PODPISU) ?? ""),
};

/** Podpis webhooka w formacie atrapy (do testów i symulacji). */
export const podpiszWebhookAtrapy = (sekret: string, body: string, t?: number) => podpisz(sekret, body, t);

/** Wybór operatora: OPERATOR_POLACZEN (dawniej VOIP_OPERATOR), domyślnie atrapa – jedyna dostępna implementacja. */
export function operatorVoip(env: Record<string, string | undefined> = process.env): OperatorVoip {
  const nazwa = env.OPERATOR_POLACZEN || env.VOIP_OPERATOR;
  if (nazwa && nazwa !== "atrapa") console.warn(`OPERATOR_POLACZEN=${nazwa}: brak adaptera, używam atrapy.`);
  return atrapaOperatora;
}
export const operatorPolaczen = operatorVoip;

/** Numer Piecomatu wyświetlany klientom (NUMER_PIECOMATU) w formacie +48XXXXXXXXX; brak albo błędny = null („do weryfikacji”). */
export function numerPiecomatu(env: Record<string, string | undefined> = process.env): string | null {
  const t = (env.NUMER_PIECOMATU ?? "").replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "");
  return /^\d{9}$/.test(t) ? `+48${t}` : null;
}

/** Sekret podpisu webhooków operatora: OPERATOR_POLACZEN_SEKRET (min. 16 znaków) ma pierwszeństwo przed sekretem z panelu. */
export function sekretOperatoraZeSrodowiska(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.OPERATOR_POLACZEN_SEKRET ?? "";
  return s.length >= 16 ? s : null;
}

/** Nagranie atrapy: znacznik bez pliku u operatora (odsłuch w panelu – cisza, oznaczona „demo”). */
export const NAGRANIE_ATRAPY = "atrapa:nagranie/";
export const jestNagraniemAtrapy = (url: string | null | undefined) => !!url && url.startsWith(NAGRANIE_ATRAPY);

/** Numer do wyświetlenia: +48000123456 → „+48 000 123 456”. */
export const formatNumeru = (n: string) => n.replace(/^\+48(\d{3})(\d{3})(\d{3})$/, "+48 $1 $2 $3");
