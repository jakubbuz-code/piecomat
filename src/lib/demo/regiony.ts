/** 16 województw (kody TERYT). */
export const wojewodztwa = [
  { id: "02", nazwa: "dolnośląskie" }, { id: "04", nazwa: "kujawsko-pomorskie" }, { id: "06", nazwa: "lubelskie" },
  { id: "08", nazwa: "lubuskie" }, { id: "10", nazwa: "łódzkie" }, { id: "12", nazwa: "małopolskie" },
  { id: "14", nazwa: "mazowieckie" }, { id: "16", nazwa: "opolskie" }, { id: "18", nazwa: "podkarpackie" },
  { id: "20", nazwa: "podlaskie" }, { id: "22", nazwa: "pomorskie" }, { id: "24", nazwa: "śląskie" },
  { id: "26", nazwa: "świętokrzyskie" }, { id: "28", nazwa: "warmińsko-mazurskie" }, { id: "30", nazwa: "wielkopolskie" },
  { id: "32", nazwa: "zachodniopomorskie" },
] as const;

export interface Lokalizacja { kod: string; wojewodztwo: string; powiat: string; gmina: string; strefa: number | null; demo: boolean }

/**
 * Pokazowe mapowanie kilku kodów pocztowych. Pełna tabela kodów → gmina (z danych Poczty Polskiej / TERYT)
 * oraz strefy klimatyczne z normy dojdą w fazie B. Strefa = null → „do weryfikacji”.
 */
const kody: Lokalizacja[] = [
  { kod: "30-", wojewodztwo: "małopolskie", powiat: "Kraków", gmina: "Kraków", strefa: null, demo: true },
  { kod: "32-0", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka", strefa: null, demo: true },
  { kod: "34-", wojewodztwo: "małopolskie", powiat: "nowotarski", gmina: "Nowy Targ", strefa: null, demo: true },
  { kod: "0", wojewodztwo: "mazowieckie", powiat: "Warszawa", gmina: "Warszawa", strefa: null, demo: true },
  { kod: "05-5", wojewodztwo: "mazowieckie", powiat: "piaseczyński", gmina: "Piaseczno", strefa: null, demo: true },
  { kod: "4", wojewodztwo: "śląskie", powiat: "Katowice", gmina: "Katowice", strefa: null, demo: true },
  { kod: "6", wojewodztwo: "wielkopolskie", powiat: "Poznań", gmina: "Poznań", strefa: null, demo: true },
];

export function lokalizacjaZKodu(kod: string): Lokalizacja | null {
  const k = kod.trim();
  if (!/^\d{2}-\d{3}$/.test(k)) return null;
  const trafienie = [...kody].sort((a, b) => b.kod.length - a.kod.length).find((x) => k.startsWith(x.kod));
  // Kod spoza tabeli = lokalizacja nieznana (null). Nie zgadujemy województwa: zapytanie trafia do kolejki ręcznej,
  // a montaż jest wyceniany po kontakcie (wcześniej nieznany kod był traktowany jak małopolskie).
  return trafienie ? { ...trafienie, kod: k } : null;
}
