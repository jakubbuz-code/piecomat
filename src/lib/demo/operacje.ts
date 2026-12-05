import type { Instalator, Zapytanie } from "@/lib/typy";

/** Instalatorzy pokazowi – fikcyjne firmy, NIP-y nieprawdziwe. */
export const instalatorzy: Instalator[] = [
  { id: "i1", nazwa: "Demo Instal Kraków", nip: "000-000-00-01", miasto: "Kraków", wojewodztwa: ["małopolskie"], powiaty: ["Kraków", "wielicki"], kategorie: ["kociol-pellet", "pompa-ciepla-powietrze-woda", "kociol-zgazowujacy-drewno"], aktywny: true, wstrzymany: false, certyfikaty: [{ nazwa: "F-gaz (demo)", wazneDo: "2027-03-31" }, { nazwa: "Autoryzacja DemoTherm", wazneDo: "2026-12-20" }], odbior: "webhook", sredniCzasReakcjiMin: 42, demo: true },
  { id: "i2", nazwa: "Demo Ciepło Podhale", nip: "000-000-00-02", miasto: "Nowy Targ", wojewodztwa: ["małopolskie"], powiaty: ["nowotarski"], kategorie: ["pompa-ciepla-powietrze-woda", "kociol-pellet"], aktywny: true, wstrzymany: false, certyfikaty: [{ nazwa: "F-gaz (demo)", wazneDo: "2028-01-15" }], odbior: "crm", sredniCzasReakcjiMin: 95, demo: true },
  { id: "i3", nazwa: "Demo Termo Warszawa", nip: "000-000-00-03", miasto: "Warszawa", wojewodztwa: ["mazowieckie"], powiaty: [], kategorie: ["pompa-ciepla-powietrze-woda", "kociol-gazowy"], aktywny: true, wstrzymany: true, certyfikaty: [], odbior: "email", sredniCzasReakcjiMin: 180, demo: true },
  { id: "i4", nazwa: "Demo Eko-Serwis Śląsk", nip: "000-000-00-04", miasto: "Katowice", wojewodztwa: ["śląskie"], powiaty: [], kategorie: ["kociol-pellet", "kociol-zgazowujacy-drewno"], aktywny: false, wstrzymany: false, certyfikaty: [{ nazwa: "OC (demo)", wazneDo: "2027-06-30" }], odbior: "email", sredniCzasReakcjiMin: null, demo: true },
];

export const instalator = (id: string | null | undefined) => instalatorzy.find((i) => i.id === id);

/** Przydziały: powiat nadpisuje województwo (sekcja 12). */
export const przydzialy = [
  { id: "p1", woj: "małopolskie", powiat: null as string | null, instalatorId: "i1", kolejnosc: 1 },
  { id: "p2", woj: "małopolskie", powiat: "nowotarski", instalatorId: "i2", kolejnosc: 1 },
  { id: "p3", woj: "małopolskie", powiat: null, instalatorId: "i2", kolejnosc: 2 },
  { id: "p4", woj: "mazowieckie", powiat: null, instalatorId: "i3", kolejnosc: 1 },
];

/** Pełna kolejka instalatorów dla lokalizacji: najpierw przydziały na powiat, potem na województwo, wg kolejności. */
export function kolejkaInstalatorow(woj: string, powiat: string, kategoria?: string): string[] {
  const pasuje = (id: string) => {
    const i = instalator(id);
    return Boolean(i && i.aktywny && !i.wstrzymany && (!kategoria || i.kategorie.includes(kategoria)));
  };
  const posortuj = (l: typeof przydzialy) => [...l].sort((a, b) => a.kolejnosc - b.kolejnosc).map((p) => p.instalatorId);
  const ids = [...posortuj(przydzialy.filter((p) => p.woj === woj && p.powiat === powiat)), ...posortuj(przydzialy.filter((p) => p.woj === woj && !p.powiat))];
  return [...new Set(ids)].filter(pasuje);
}

export function rekomendowanyInstalator(woj: string, powiat: string, kategoria?: string) {
  const pasuje = (id: string) => {
    const i = instalator(id);
    return i && i.aktywny && !i.wstrzymany && (!kategoria || i.kategorie.includes(kategoria));
  };
  const naPowiat = przydzialy.filter((p) => p.woj === woj && p.powiat === powiat).sort((a, b) => a.kolejnosc - b.kolejnosc).find((p) => pasuje(p.instalatorId));
  const naWoj = przydzialy.filter((p) => p.woj === woj && !p.powiat).sort((a, b) => a.kolejnosc - b.kolejnosc).find((p) => pasuje(p.instalatorId));
  return instalator((naPowiat ?? naWoj)?.instalatorId) ?? null;
}

const teraz = new Date("2026-12-05T11:00:00Z").getTime();
const h = (godz: number) => new Date(teraz - godz * 3600_000).toISOString();

export const zapytania: Zapytanie[] = [
  { id: "z1", numer: "PCM-2026-00118", utworzono: h(0.5), status: "przydzielone", klient: { imie: "Anna (demo)", telefon: "+48 600 000 101", email: "anna@example.com" }, kodPocztowy: "32-020", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka", kategoria: "kociol-pellet", produkt: "demotherm-pellet-16", wersja: "srednia", metraz: 140, rokBudowy: "1996–2008", zapotrzebowanieKw: 12.6, wycenaBrutto: 31180, cennik: "cennik instalatora Demo Instal Kraków", instalatorId: "i1", zrodlo: "google / cpc", termin: "do 3 miesięcy", zdjecia: 4, dostarczenia: [{ kanal: "webhook", status: "dostarczone", kiedy: h(0.5), ms: 820, proba: 1 }, { kanal: "CRM (mock)", status: "dostarczone", kiedy: h(0.5), ms: 1240, proba: 1 }], demo: true },
  { id: "z2", numer: "PCM-2026-00117", utworzono: h(3), status: "przyjete", klient: { imie: "Piotr (demo)", telefon: "+48 600 000 102", email: null }, kodPocztowy: "30-418", wojewodztwo: "małopolskie", powiat: "Kraków", gmina: "Kraków", kategoria: "pompa-ciepla-powietrze-woda", produkt: "demotherm-air-10-monoblok", wersja: "srednia", metraz: 165, rokBudowy: "2009–2016", zapotrzebowanieKw: 11.6, wycenaBrutto: null, cennik: "cennik regionalny (małopolskie)", instalatorId: "i1", zrodlo: "poradnik PDF", termin: "w tym sezonie", zdjecia: 0, dostarczenia: [{ kanal: "webhook", status: "blad", kiedy: h(3), ms: null, proba: 1 }, { kanal: "webhook", status: "dostarczone", kiedy: h(2.9), ms: 910, proba: 2 }], demo: true },
  { id: "z3", numer: "PCM-2026-00116", utworzono: h(5), status: "do_recznego_przydzialu", klient: { imie: "Marek (demo)", telefon: "+48 600 000 103", email: "marek@example.com" }, kodPocztowy: "15-001", wojewodztwo: "podlaskie", powiat: "Białystok", gmina: "Białystok", kategoria: "kociol-zgazowujacy-drewno", produkt: null, wersja: null, metraz: 210, rokBudowy: "przed 1980", zapotrzebowanieKw: 23.1, wycenaBrutto: null, cennik: "brak cennika – wycena po kontakcie", instalatorId: null, zrodlo: "organiczne", termin: "do 6 miesięcy", zdjecia: 2, dostarczenia: [{ kanal: "kolejka ręczna", status: "w_kolejce", kiedy: h(5), ms: null, proba: 0 }], demo: true },
  { id: "z4", numer: "PCM-2026-00115", utworzono: h(26), status: "ogledziny", klient: { imie: "Ewa (demo)", telefon: "+48 600 000 104", email: "ewa@example.com" }, kodPocztowy: "34-400", wojewodztwo: "małopolskie", powiat: "nowotarski", gmina: "Nowy Targ", kategoria: "pompa-ciepla-powietrze-woda", produkt: "demotherm-air-12-split-premium", wersja: "premium", metraz: 190, rokBudowy: "1980–1995", zapotrzebowanieKw: 17.9, wycenaBrutto: 59140, cennik: "cennik instalatora Demo Ciepło Podhale", instalatorId: "i2", zrodlo: "facebook", termin: "do 3 miesięcy", zdjecia: 7, dostarczenia: [{ kanal: "CRM (mock)", status: "dostarczone", kiedy: h(26), ms: 1530, proba: 1 }], demo: true },
  { id: "z5", numer: "PCM-2026-00114", utworzono: h(30), status: "wygasle", klient: { imie: "Tomasz (demo)", telefon: "+48 600 000 105", email: null }, kodPocztowy: "05-500", wojewodztwo: "mazowieckie", powiat: "piaseczyński", gmina: "Piaseczno", kategoria: "kociol-gazowy", produkt: "demotherm-gaz-24-kondens", wersja: "srednia", metraz: 120, rokBudowy: "od 2017", zapotrzebowanieKw: 6, wycenaBrutto: null, cennik: "brak cennika – wycena po kontakcie", instalatorId: "i3", zrodlo: "google / organic", termin: "nie wiem", zdjecia: 0, dostarczenia: [{ kanal: "e-mail", status: "dostarczone", kiedy: h(30), ms: 2100, proba: 1 }], demo: true },
  { id: "z6", numer: "PCM-2026-00113", utworzono: h(50), status: "oferta", klient: { imie: "Katarzyna (demo)", telefon: "+48 600 000 106", email: "kasia@example.com" }, kodPocztowy: "30-002", wojewodztwo: "małopolskie", powiat: "Kraków", gmina: "Kraków", kategoria: "kociol-pellet", produkt: "demotherm-pellet-12", wersja: "budzet", metraz: 100, rokBudowy: "1996–2008", zapotrzebowanieKw: 9, wycenaBrutto: 25660, cennik: "cennik regionalny (małopolskie)", instalatorId: "i1", zrodlo: "google / cpc", termin: "w tym sezonie", zdjecia: 3, dostarczenia: [{ kanal: "webhook", status: "dostarczone", kiedy: h(50), ms: 700, proba: 1 }], demo: true },
  { id: "z7", numer: "PCM-2026-00112", utworzono: h(75), status: "wygrana", klient: { imie: "Robert (demo)", telefon: "+48 600 000 107", email: null }, kodPocztowy: "32-020", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka", kategoria: "kociol-zgazowujacy-drewno", produkt: "demotherm-wood-18", wersja: "srednia", metraz: 180, rokBudowy: "1980–1995", zapotrzebowanieKw: 16.2, wycenaBrutto: 36830, cennik: "cennik instalatora Demo Instal Kraków", instalatorId: "i1", zrodlo: "polecenie", termin: "pilne", zdjecia: 5, dostarczenia: [{ kanal: "webhook", status: "dostarczone", kiedy: h(75), ms: 640, proba: 1 }], demo: true },
  { id: "z8", numer: "PCM-2026-00111", utworzono: h(96), status: "montaz", klient: { imie: "Zofia (demo)", telefon: "+48 600 000 108", email: "zofia@example.com" }, kodPocztowy: "34-400", wojewodztwo: "małopolskie", powiat: "nowotarski", gmina: "Nowy Targ", kategoria: "kociol-pellet", produkt: "demotherm-pellet-20-premium", wersja: "premium", metraz: 200, rokBudowy: "przed 1980", zapotrzebowanieKw: 19.5, wycenaBrutto: 42580, cennik: "cennik regionalny (powiat nowotarski)", instalatorId: "i2", zrodlo: "google / cpc", termin: "pilne", zdjecia: 6, dostarczenia: [{ kanal: "CRM (mock)", status: "mail_awaryjny", kiedy: h(96), ms: null, proba: 3 }], demo: true },
];

export const zapytanie = (id: string) => zapytania.find((z) => z.id === id);

export const etykietaStatusu: Record<Zapytanie["status"], string> = {
  nowe: "Nowe", do_recznego_przydzialu: "Do ręcznego przydziału", przydzielone: "Przydzielone", przyjete: "Przyjęte",
  odrzucone: "Odrzucone", kontakt: "Kontakt", ogledziny: "Oględziny", oferta: "Oferta", montaz: "Montaż",
  wygrana: "Wygrana", przegrana: "Przegrana", wygasle: "Wygasło",
};

/** Raporty pokazowe (fikcyjne liczby). */
export const raport = {
  lejek: [
    { etap: "Start doboru", liczba: 1840 },
    { etap: "Wynik doboru", liczba: 1210 },
    { etap: "Zapytanie", liczba: 236 },
    { etap: "Przyjęte", liczba: 198 },
    { etap: "Montaż", liczba: 41 },
  ],
  wojewodztwa: [
    { nazwa: "małopolskie", zapytania: 112 }, { nazwa: "śląskie", zapytania: 41 }, { nazwa: "mazowieckie", zapytania: 38 },
    { nazwa: "podkarpackie", zapytania: 21 }, { nazwa: "podlaskie", zapytania: 14 }, { nazwa: "inne", zapytania: 10 },
  ],
  kategorie: [
    { nazwa: "Kotły na pellet", udzial: 41 }, { nazwa: "Pompy ciepła p-w", udzial: 37 }, { nazwa: "Zgazowujące drewno", udzial: 14 }, { nazwa: "Inne", udzial: 8 },
  ],
  tygodnie: [
    { tydzien: "41", zapytania: 22 }, { tydzien: "42", zapytania: 27 }, { tydzien: "43", zapytania: 31 }, { tydzien: "44", zapytania: 29 },
    { tydzien: "45", zapytania: 36 }, { tydzien: "46", zapytania: 41 }, { tydzien: "47", zapytania: 38 }, { tydzien: "48", zapytania: 44 },
  ],
};
