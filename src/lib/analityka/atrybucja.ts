import { KANALY, WZOR_PRZEBIEGU, type Kanal } from "@/lib/sciezka/lejek";
import { bezpiecznaSciezka } from "./analityka";

/**
 * Atrybucja bez ciasteczek (12.12): „pierwszy dotyk” = strona wejścia, domena odsyłacza, parametry utm i kategoria
 * kanału. Bez gclid/fbclid (identyfikatory kliknięć), bez pełnego adresu odsyłacza, bez danych osobowych.
 * Funkcje czyste – używane w przeglądarce (zapis) i na serwerze (walidacja pól formularza).
 */
export interface PierwszyDotyk {
  kanal: Kanal;
  wejscie: string;
  odsylacz: string | null;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  /** Dzień pierwszego wejścia (RRRR-MM-DD) – bez godziny. */
  dzien: string;
}

const POLA_UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
const WYSZUKIWARKI = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|seznam|onet|wp|interia)\.[a-z.]+$/;
const SPOLECZNOSCI = /(^|\.)(facebook|fb|instagram|t|twitter|x|linkedin|youtube|tiktok|pinterest|reddit|wykop)\.(com|co|pl|me)$/;
const czystyTekst = (v: string | null | undefined, maks = 60) => (v ? v.replace(/[^\p{L}0-9 ._+-]/gu, "").slice(0, maks) || undefined : undefined);

/** Domena odsyłacza (bez ścieżki i parametrów) albo null. */
export function domenaOdsylacza(odsylacz: string | null | undefined): string | null {
  if (!odsylacz) return null;
  try {
    const u = new URL(odsylacz);
    return u.protocol === "http:" || u.protocol === "https:" ? u.hostname.replace(/^www\./, "").toLowerCase().slice(0, 80) : null;
  } catch {
    return null;
  }
}

/** Kategoria kanału z parametrów wejścia (kolejność: płatne → e-mail → społeczności → kampania → odsyłacz). */
export function kanalZrodla(o: { utm?: Partial<Record<(typeof POLA_UTM)[number], string>>; maIdKlikniecia?: boolean; odsylacz: string | null; hostStrony: string }): Kanal {
  const medium = (o.utm?.utm_medium ?? "").toLowerCase();
  if (o.maIdKlikniecia || /^(cpc|ppc|paid|paidsearch|paid_search|display|cpm)$/.test(medium)) return "platne";
  if (/^(e-?mail|newsletter)$/.test(medium)) return "email";
  if (/^(social|social-media|social_media|sm)$/.test(medium)) return "spolecznosci";
  if (o.utm?.utm_source) return "kampania";
  const d = o.odsylacz;
  if (!d) return "bezposrednie";
  if (d === o.hostStrony.replace(/^www\./, "").toLowerCase()) return "wewnetrzne";
  if (WYSZUKIWARKI.test(d)) return "wyszukiwarka";
  if (SPOLECZNOSCI.test(d)) return "spolecznosci";
  return "odeslanie";
}

/** Pierwszy dotyk z adresu strony wejścia i nagłówka document.referrer. */
export function zbudujPierwszyDotyk(adres: string, odsylacz: string | null, teraz = new Date()): PierwszyDotyk {
  const u = new URL(adres);
  const utm: Partial<Record<(typeof POLA_UTM)[number], string>> = {};
  for (const k of POLA_UTM) { const v = czystyTekst(u.searchParams.get(k)); if (v) utm[k] = v; }
  const domena = domenaOdsylacza(odsylacz);
  const kanal = kanalZrodla({ utm, maIdKlikniecia: ["gclid", "gbraid", "wbraid", "fbclid", "msclkid"].some((k) => u.searchParams.has(k)), odsylacz: domena, hostStrony: u.hostname });
  return { kanal, wejscie: bezpiecznaSciezka(u.pathname), odsylacz: kanal === "wewnetrzne" ? null : domena, ...utm, dzien: teraz.toISOString().slice(0, 10) };
}

/**
 * Walidacja pól z formularza zapytania (pola ukryte `przebieg` i `atrybucja` – JSON). Nieprawidłowe = pomijane
 * (atrybucja nigdy nie blokuje wysłania zapytania). Zwraca obiekt płaski (string → string) do kolumny Zapytanie.atrybucja.
 */
export function atrybucjaZFormularza(przebieg: string | null | undefined, json: string | null | undefined): { przebieg: string | null; atrybucja: Record<string, string> | null } {
  const p = przebieg && WZOR_PRZEBIEGU.test(przebieg) ? przebieg : null;
  if (!json || json.length > 1000) return { przebieg: p, atrybucja: null };
  let surowe: unknown;
  try { surowe = JSON.parse(json); } catch { return { przebieg: p, atrybucja: null }; }
  if (!surowe || typeof surowe !== "object" || Array.isArray(surowe)) return { przebieg: p, atrybucja: null };
  const o = surowe as Record<string, unknown>;
  const kanal = typeof o.kanal === "string" && (KANALY as readonly string[]).includes(o.kanal) ? o.kanal : null;
  if (!kanal) return { przebieg: p, atrybucja: null };
  const wynik: Record<string, string> = { kanal };
  if (typeof o.wejscie === "string" && o.wejscie.startsWith("/")) wynik.wejscie = bezpiecznaSciezka(o.wejscie);
  const domena = typeof o.odsylacz === "string" ? czystyTekst(o.odsylacz, 80) : undefined;
  if (domena && /^[a-z0-9.-]+$/i.test(domena)) wynik.odsylacz = domena.toLowerCase();
  for (const k of POLA_UTM) { const v = typeof o[k] === "string" ? czystyTekst(o[k] as string) : undefined; if (v) wynik[k] = v; }
  if (typeof o.dzien === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.dzien)) wynik.dzien = o.dzien;
  return { przebieg: p, atrybucja: wynik };
}
