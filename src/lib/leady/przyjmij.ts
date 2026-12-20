import type { Dostarczenie, Kanal, KomunikatLeada, LeadV1, Magazyn, MocLeada, NoweZapytanie, PodgladLeadaV1, ZapisaneZapytanie } from "@/lib/leady/typy";
import type { StatusZapytania } from "@/generated/prisma/enums";
import { widocznyKontakt } from "@/lib/zapytania/przejscia";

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

/** Cel dostarczenia „CRM Piecomatu” (własny system operatora – dostaje pełny lead, to nie jest instalator). */
export const CEL_PIECOMAT = "piecomat";
/** Przyrostek klucza idempotencji dostarczenia pełnego leada (z kontaktem) po przyjęciu. */
export const PRZYROSTEK_KONTAKTU = ":kontakt";

/** Pola domu, które mogą trafić do podglądu (bez kodu pocztowego – to część adresu). */
const POLA_DOMU_PODGLADU = ["metraz", "rokBudowy", "ocieplenie", "ogrzewanie", "paliwo", "zuzycie", "osoby", "komin"] as const;

const liczbaLubNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Moc z migawki zapytania: pole mocKw albo wynik doboru zapisany przy wysyłce. */
export function mocZZapytania(z: Pick<ZapisaneZapytanie, "mocKw" | "wynikDoboru">): MocLeada {
  const w = z.wynikDoboru ?? {};
  const kw = liczbaLubNull(z.mocKw) ?? liczbaLubNull(w.mocKw);
  const zakres = Array.isArray(w.zakresWskaznikowyKw) && w.zakresWskaznikowyKw.length === 2 && w.zakresWskaznikowyKw.every((x) => typeof x === "number")
    ? (w.zakresWskaznikowyKw as [number, number]) : null;
  return { kw, zakresKw: zakres, doWeryfikacji: kw == null || w.doWeryfikacji === true };
}

const zestawZZapytania = (z: ZapisaneZapytanie) => (z.kategoria || z.produktSlug ? { kategoria: z.kategoria, produkt: z.produktSlug, wersja: z.wersja } : null);

/** Pełny lead z danymi kontaktowymi – tylko dla CRM Piecomatu i dla instalatora PO przyjęciu (dostarczKontakt). */
export function zbudujLead(z: ZapisaneZapytanie): LeadV1 {
  return {
    wersja: 1,
    zdarzenie: "zapytanie.przyjete",
    numer: z.numer,
    utworzono: z.utworzono.toISOString(),
    typZapytania: z.typZapytania ?? "wycena",
    klient: { imie: z.imie, telefon: `+48${z.telefon}`, email: z.email },
    lokalizacja: { kodPocztowy: z.kodPocztowy, wojewodztwo: z.wojewodztwo, powiat: z.powiat, gmina: z.gmina },
    dom: z.daneDomu,
    wynikDoboru: z.wynikDoboru,
    moc: mocZZapytania(z),
    zestaw: zestawZZapytania(z),
    bom: z.bom,
    wycena: z.wycena,
    dotacja: z.dotacja ?? null,
    termin: z.termin,
    wiadomosc: z.wiadomosc ?? null,
    kwotaOfertyBrutto: z.kwotaOfertyBrutto ?? null,
    zgody: z.zgody.map((g) => ({ ...g, kiedy: z.utworzono.toISOString() })),
    zrodlo: z.zrodlo,
  };
}

/**
 * Zanonimizowany podgląd (przed przyjęciem): powiat/gmina, dom bez adresu, moc, zestaw, BOM, wycena, dotacja, termin.
 * Jedna reguła dla webhooka, e-maila, API i panelu instalatora – kontakt dopiero po przyjęciu i opłacie.
 */
export function zbudujPodglad(z: ZapisaneZapytanie): PodgladLeadaV1 {
  const dom = Object.fromEntries(POLA_DOMU_PODGLADU.filter((k) => z.daneDomu[k] !== undefined).map((k) => [k, z.daneDomu[k]]));
  return {
    wersja: 1,
    zdarzenie: "zapytanie.przydzielone",
    numer: z.numer,
    utworzono: z.utworzono.toISOString(),
    typZapytania: z.typZapytania ?? "wycena",
    klient: null,
    lokalizacja: { wojewodztwo: z.wojewodztwo, powiat: z.powiat, gmina: z.gmina },
    dom,
    moc: mocZZapytania(z),
    zestaw: zestawZZapytania(z),
    bom: z.bom,
    wycena: z.wycena,
    dotacja: z.dotacja ?? null,
    termin: z.termin,
    maOferteDoSprawdzenia: z.kwotaOfertyBrutto != null,
  };
}

/** Czy instalator `cel` może już dostać kontakt: zapytanie u niego i przyjęte (opłata pobrana w tej samej transakcji). */
export const kontaktDozwolony = (z: Pick<ZapisaneZapytanie, "instalatorId" | "status">, cel: string | null) =>
  !!cel && z.instalatorId === cel && widocznyKontakt(z.status as StatusZapytania);

/**
 * Treść dla danego dostarczenia: CRM Piecomatu – pełny lead; dostarczenie „:kontakt” – pełny lead tylko, gdy kontakt
 * jest już dozwolony (inaczej null = anulować); każde inne (instalator, nadzór) – podgląd bez kontaktu.
 */
export function komunikatDla(d: Pick<Dostarczenie, "cel" | "kluczIdempotencji">, z: ZapisaneZapytanie): KomunikatLeada | null {
  if (d.cel === CEL_PIECOMAT) return zbudujLead(z);
  if (d.kluczIdempotencji.endsWith(PRZYROSTEK_KONTAKTU)) return kontaktDozwolony(z, d.cel) ? zbudujLead(z) : null;
  return zbudujPodglad(z);
}

export type WynikPrzyjecia =
  | { rodzaj: "przyjete"; zapytanie: ZapisaneZapytanie; dostarczenia: Dostarczenie[] }
  | { rodzaj: "oczekuje_na_sms"; zapytanie: ZapisaneZapytanie }
  | { rodzaj: "duplikat"; numer: string };

async function wyslijJedno(d: Dostarczenie, kanal: Kanal, lead: KomunikatLeada, zal: Zaleznosci): Promise<Dostarczenie> {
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
  // Podwyższone ryzyko: zapisujemy, ale nie wysyłamy (instalator płaci za umówione spotkanie) do czasu potwierdzenia kodem SMS.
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
  if (instalatorId && zal.poPrzydziale) await zal.poPrzydziale(zapytanie.id, instalatorId, (zal.teraz ?? (() => new Date()))());
  // Przy przekazaniu do kolejnego instalatora CRM Piecomatu już ma zapytanie: wysyłamy tylko do nowego odbiorcy.
  const kanaly = (await zal.kanalyDla(instalatorId)).filter((k) => !opcje.bezCrm || k.cel !== CEL_PIECOMAT);
  const z = zapytanie;
  const pary = await Promise.all(
    kanaly.map(async ({ kanal, cel }) => ({
      kanal,
      d: await zal.magazyn.utworzDostarczenie({ zapytanieId: z.id, kanal: kanal.nazwa, cel, kluczIdempotencji: `${z.numer}:${kanal.nazwa}:${cel ?? "-"}` }),
    })),
  );
  // Instalator (i nadzór) dostaje podgląd bez kontaktu; pełny lead tylko CRM Piecomatu (komunikatDla).
  return Promise.all(pary.map(({ kanal, d }) => wyslijJedno(d, kanal, komunikatDla(d, z)!, zal)));
}

/**
 * Druga faza dostarczania: po przyjęciu zapytania (i pobraniu opłaty) instalator dostaje pełny lead z kontaktem
 * (zdarzenie „zapytanie.przyjete”) kanałami integracji (webhook, CRM). E-mail nie przenosi kontaktu – instalator
 * widzi go w panelu. Bez przyjęcia (status inny niż po przyjęciu albo cudze zapytanie) nic nie jest wysyłane.
 */
export async function dostarczKontakt(zapytanie: ZapisaneZapytanie, zal: Zaleznosci): Promise<Dostarczenie[]> {
  const inst = zapytanie.instalatorId;
  if (!kontaktDozwolony(zapytanie, inst)) return [];
  const kanaly = (await zal.kanalyDla(inst)).filter((k) => k.cel === inst && k.kanal.nazwa !== "email");
  const wyniki: Dostarczenie[] = [];
  for (const { kanal, cel } of kanaly) {
    const d = await zal.magazyn.utworzDostarczenie({ zapytanieId: zapytanie.id, kanal: kanal.nazwa, cel, kluczIdempotencji: `${zapytanie.numer}:${kanal.nazwa}:${cel}${PRZYROSTEK_KONTAKTU}` });
    wyniki.push(await wyslijJedno(d, kanal, zbudujLead(zapytanie), zal));
  }
  return wyniki;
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
    const komunikat = komunikatDla(d, z);
    if (!komunikat) {
      // Kontakt już niedozwolony (np. zapytanie przekazane dalej) – nie ponawiamy.
      wyniki.push(await zal.magazyn.zaktualizujDostarczenie(d.id, { status: "BLAD", odpowiedz: "anulowano: kontakt niedostępny dla tego odbiorcy", nastepnaProba: null }));
      continue;
    }
    wyniki.push(await wyslijJedno(d, kanal, komunikat, zal));
  }
  return wyniki;
}
