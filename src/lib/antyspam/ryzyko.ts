/**
 * Ocena ryzyka fałszywego zapytania (sekcja 16). Kod SMS NIE jest obowiązkowy dla wszystkich:
 * włącza się tylko przy podwyższonym ryzyku albo gdy nadzór włączy go globalnie.
 * Progi i wagi są konfigurowalne w panelu nadzoru; wartości poniżej to ustawienia startowe do kalibracji.
 */
export interface RegulyRyzyka {
  smsGlobalnie: boolean;
  progSms: number;
  progBlokady: number;
  maksZIpNaGodzine: number;
  minCzasWypelnieniaS: number;
  wagi: { wieleZIp: number; szybkieWypelnienie: number; nietypowyNumer: number; niespojneDane: number; brakJs: number };
}

export const domyslneReguly: RegulyRyzyka = {
  smsGlobalnie: false,
  progSms: 40,
  progBlokady: 100,
  maksZIpNaGodzine: 3,
  minCzasWypelnieniaS: 4,
  wagi: { wieleZIp: 40, szybkieWypelnienie: 30, nietypowyNumer: 40, niespojneDane: 20, brakJs: 20 },
};

export interface SygnalyZgloszenia {
  telefon: string; // 9 cyfr
  imie: string;
  email: string | null;
  czasWypelnieniaS: number | null; // null = brak JS / brak znacznika
  zgloszenZIpOstatniaGodz: number;
}

export interface OcenaRyzyka { punkty: number; powody: string[]; decyzja: "przyjmij" | "sms" | "blokuj" }

/** Numery oczywiście fałszywe: same te same cyfry, ciągi rosnące/malejące, prefiksy spoza numeracji komórkowej/stacjonarnej PL. */
export function nietypowyNumer(tel: string): boolean {
  if (!/^\d{9}$/.test(tel)) return true;
  if (/^(\d)\1{8}$/.test(tel)) return true;
  if ("0123456789012".includes(tel) || "9876543210987".includes(tel)) return true;
  if (/^(\d{3})\1{2}$/.test(tel)) return true;
  return tel.startsWith("0");
}

export function ocenRyzyko(s: SygnalyZgloszenia, r: RegulyRyzyka = domyslneReguly): OcenaRyzyka {
  const powody: string[] = [];
  let punkty = 0;
  const dodaj = (w: number, powod: string) => { punkty += w; powody.push(powod); };
  if (s.zgloszenZIpOstatniaGodz >= r.maksZIpNaGodzine) dodaj(r.wagi.wieleZIp, `wiele zgłoszeń z jednego adresu IP (${s.zgloszenZIpOstatniaGodz}/h)`);
  if (s.czasWypelnieniaS == null) dodaj(r.wagi.brakJs, "brak znacznika czasu formularza");
  else if (s.czasWypelnieniaS < r.minCzasWypelnieniaS) dodaj(r.wagi.szybkieWypelnienie, `formularz wypełniony w ${s.czasWypelnieniaS.toFixed(1)} s`);
  if (nietypowyNumer(s.telefon)) dodaj(r.wagi.nietypowyNumer, "nietypowy numer telefonu");
  if (/\d/.test(s.imie) || /https?:|www\./i.test(s.imie) || (s.email && /https?:/i.test(s.email))) dodaj(r.wagi.niespojneDane, "niespójne dane (cyfry lub linki w imieniu)");
  const decyzja = punkty >= r.progBlokady ? "blokuj" : r.smsGlobalnie || punkty >= r.progSms ? "sms" : "przyjmij";
  return { punkty, powody, decyzja };
}
