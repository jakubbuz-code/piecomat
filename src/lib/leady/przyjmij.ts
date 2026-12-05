import type { Dostarczenie, Kanal, LeadV1, Magazyn, NoweZapytanie, ZapisaneZapytanie } from "@/lib/leady/typy";

/** Parametry konfigurowalne w panelu nadzoru (moduły). Wartości domyślne – do ustawienia przez nadzór. */
export interface UstawieniaDostarczania {
  oknoDeduplikacjiGodz: number;
  maksProb: number;
  /** Odstępy kolejnych prób w sekundach. */
  odstepyS: number[];
}
export const domyslneUstawienia: UstawieniaDostarczania = { oknoDeduplikacjiGodz: 24, maksProb: 3, odstepyS: [60, 300, 1800] };

export interface Zaleznosci {
  magazyn: Magazyn;
  przydziel: (woj: string | null, powiat: string | null, kategoria: string | null) => string | null | Promise<string | null>;
  kanalyDla: (instalatorId: string | null) => { kanal: Kanal; cel: string | null }[] | Promise<{ kanal: Kanal; cel: string | null }[]>;
  kanalPoKanale: (nazwa: string, cel: string | null) => Kanal | null | Promise<Kanal | null>;
  mailAwaryjny: Kanal;
  /** Wywoływane po przydzieleniu zapytania instalatorowi (start odliczania czasu reakcji, moduł 15a). */
  poPrzydziale?: (zapytanieId: string, instalatorId: string, teraz: Date) => Promise<void>;
  teraz?: () => Date;
  ustawienia?: UstawieniaDostarczania;
}

export const normalizujTelefon = (t: string) => t.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "");

export function zbudujLead(z: ZapisaneZapytanie): LeadV1 {
  return {
    wersja: 1,
    numer: z.numer,
    utworzono: z.utworzono.toISOString(),
    klient: { imie: z.imie, telefon: `+48${z.telefon}`, email: z.email },
    lokalizacja: { kodPocztowy: z.kodPocztowy, wojewodztwo: z.wojewodztwo, powiat: z.powiat, gmina: z.gmina },
    dom: z.daneDomu,
    wynikDoboru: z.wynikDoboru,
    zestaw: z.kategoria || z.produktSlug ? { kategoria: z.kategoria, produkt: z.produktSlug, wersja: z.wersja } : null,
    bom: z.bom,
    wycena: z.wycena,
    termin: z.termin,
    zgody: z.zgody.map((g) => ({ ...g, kiedy: z.utworzono.toISOString() })),
    zrodlo: z.zrodlo,
  };
}

export type WynikPrzyjecia =
  | { rodzaj: "przyjete"; zapytanie: ZapisaneZapytanie; dostarczenia: Dostarczenie[] }
  | { rodzaj: "oczekuje_na_sms"; zapytanie: ZapisaneZapytanie }
  | { rodzaj: "duplikat"; numer: string };

async function wyslijJedno(d: Dostarczenie, kanal: Kanal, lead: LeadV1, zal: Zaleznosci): Promise<Dostarczenie> {
  const ust = zal.ustawienia ?? domyslneUstawienia;
  const teraz = (zal.teraz ?? (() => new Date()))();
  const w = await kanal.wyslij(lead, { kluczIdempotencji: d.kluczIdempotencji, cel: d.cel });
  const proby = d.proby + 1;
  if (w.ok) return zal.magazyn.zaktualizujDostarczenie(d.id, { status: "DOSTARCZONE", proby, odpowiedz: w.odpowiedz, czasMs: w.czasMs, nastepnaProba: null });
  if (proby >= ust.maksProb) {
    // Wyczerpane próby → mail awaryjny do odbiorcy i nadzoru.
    const m = await zal.mailAwaryjny.wyslij(lead, { kluczIdempotencji: `${d.kluczIdempotencji}:awaryjny`, cel: d.cel });
    return zal.magazyn.zaktualizujDostarczenie(d.id, { status: "MAIL_AWARYJNY", proby, odpowiedz: `${w.odpowiedz}; mail awaryjny: ${m.odpowiedz}`, czasMs: w.czasMs, nastepnaProba: null });
  }
  const odstep = ust.odstepyS[Math.min(proby - 1, ust.odstepyS.length - 1)];
  return zal.magazyn.zaktualizujDostarczenie(d.id, { status: "PONAWIANE", proby, odpowiedz: w.odpowiedz, czasMs: w.czasMs, nastepnaProba: new Date(teraz.getTime() + odstep * 1000) });
}

/**
 * Przyjęcie zapytania: deduplikacja po telefonie → zapis → przydział (powiat > województwo) → równoległa wysyłka
 * do CRM i kanału instalatora. Nieudane wysyłki trafiają do kolejki z ponawianiem.
 */
export async function przyjmijZapytanie(dane: NoweZapytanie, zal: Zaleznosci, opcje: { wstrzymajDoSms?: boolean } = {}): Promise<WynikPrzyjecia> {
  const ust = zal.ustawienia ?? domyslneUstawienia;
  const teraz = (zal.teraz ?? (() => new Date()))();
  const telefon = normalizujTelefon(dane.telefon);

  const dup = await zal.magazyn.znajdzDuplikat(telefon, new Date(teraz.getTime() - ust.oknoDeduplikacjiGodz * 3600_000));
  if (dup) return { rodzaj: "duplikat", numer: dup.numer };

  const instalatorId = await zal.przydziel(dane.wojewodztwo, dane.powiat, dane.kategoria);
  const numer = await zal.magazyn.nastepnyNumer(teraz.getFullYear());
  const statusDocelowy = instalatorId ? "PRZYDZIELONE" : "DO_RECZNEGO_PRZYDZIALU";
  const zapytanie = await zal.magazyn.utworzZapytanie({
    ...dane, telefon, numer, instalatorId, status: opcje.wstrzymajDoSms ? "OCZEKUJE_NA_SMS" : statusDocelowy,
  });
  // Podwyższone ryzyko: zapisujemy, ale nie wysyłamy (instalator płaci za zapytanie) do czasu potwierdzenia kodem SMS.
  if (opcje.wstrzymajDoSms) return { rodzaj: "oczekuje_na_sms", zapytanie };
  return { rodzaj: "przyjete", zapytanie, dostarczenia: await dostarczZapytanie(zapytanie, zal) };
}

/** Wysyłka zapisanego zapytania do CRM i instalatora (także po potwierdzeniu kodem SMS). */
export async function dostarczZapytanie(zapytanie: ZapisaneZapytanie, zal: Zaleznosci, opcje: { bezCrm?: boolean } = {}): Promise<Dostarczenie[]> {
  const instalatorId = zapytanie.instalatorId;
  if (zapytanie.status === "OCZEKUJE_NA_SMS") {
    const status = instalatorId ? "PRZYDZIELONE" : "DO_RECZNEGO_PRZYDZIALU";
    await zal.magazyn.ustawStatus(zapytanie.id, status);
    zapytanie = { ...zapytanie, status };
  }
  const lead = zbudujLead(zapytanie);

  if (instalatorId && zal.poPrzydziale) await zal.poPrzydziale(zapytanie.id, instalatorId, (zal.teraz ?? (() => new Date()))());
  // Przy przekazaniu do kolejnego instalatora CRM Piecomatu już ma zapytanie: wysyłamy tylko do nowego odbiorcy.
  const kanaly = (await zal.kanalyDla(instalatorId)).filter((k) => !opcje.bezCrm || k.cel !== "piecomat");
  const pary = await Promise.all(
    kanaly.map(async ({ kanal, cel }) => ({
      kanal,
      d: await zal.magazyn.utworzDostarczenie({ zapytanieId: zapytanie.id, kanal: kanal.nazwa, cel, kluczIdempotencji: `${zapytanie.numer}:${kanal.nazwa}:${cel ?? "-"}` }),
    })),
  );
  return Promise.all(pary.map(({ kanal, d }) => wyslijJedno(d, kanal, lead, zal)));
}

/** Przetworzenie kolejki: ponowienie wysyłek, których termin minął. Wywoływane przez cron (np. co minutę). */
export async function przetworzKolejke(zal: Zaleznosci, limit = 50): Promise<Dostarczenie[]> {
  const teraz = (zal.teraz ?? (() => new Date()))();
  const doWyslania = await zal.magazyn.doWyslania(teraz, limit);
  const wyniki: Dostarczenie[] = [];
  for (const d of doWyslania) {
    const z = await zal.magazyn.pobierzZapytanie(d.zapytanieId);
    const kanal = await zal.kanalPoKanale(d.kanal, d.cel);
    if (!z || !kanal) continue;
    wyniki.push(await wyslijJedno(d, kanal, zbudujLead(z), zal));
  }
  return wyniki;
}
