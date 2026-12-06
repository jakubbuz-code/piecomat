import type { WpisZum, ZrodloZum } from "./kontrole";

/**
 * Źródło listy ZUM. Właściciel nie wskazał jeszcze, skąd pobierać listę (plik, API, strona programu) –
 * do tego czasu atrapa, która zwraca null („źródło niewskazane”), więc kontrola niczego nie zgłasza ani nie zmienia.
 * Po wskazaniu źródła: dopisać adapter implementujący ZrodloZum i wybrać go w zrodloZum() (np. ZUM_ZRODLO=…).
 */
export const zrodloNiewskazane: ZrodloZum = { nazwa: "niewskazane", pobierz: async () => null };

/** Atrapa z podaną listą – do testów i pokazu. */
export const atrapaZum = (wpisy: WpisZum[]): ZrodloZum => ({ nazwa: "atrapa", pobierz: async () => wpisy });

export function zrodloZum(env: Record<string, string | undefined> = process.env): ZrodloZum {
  if (env.ZUM_ZRODLO && env.ZUM_ZRODLO !== "atrapa") console.warn(`ZUM_ZRODLO=${env.ZUM_ZRODLO}: brak adaptera, kontrola ZUM pominięta.`);
  return zrodloNiewskazane;
}
