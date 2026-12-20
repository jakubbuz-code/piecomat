import "server-only";
import { usunNagraniaUOperatora, usunNagraniaZapytania } from "@/lib/centralka/nagrania";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { normalizujTelefon } from "@/lib/leady/przyjmij";
import { domyslnaRetencja, granica, polaPoAnonimizacji, type UstawieniaRetencji } from "./retencja";
import { usunPlikiZapytania } from "@/lib/pliki/serwer";

export const KLUCZ_RETENCJI = "rodo.retencja";

export async function wczytajRetencje(): Promise<UstawieniaRetencji> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_RETENCJI } });
  return { ...domyslnaRetencja, ...((k?.wartosc ?? {}) as Partial<UstawieniaRetencji>) };
}

/** Wszystkie dane osoby powiązane z zapytaniem – także faza D (montaż, przeglądy, wniosek, opinia, finansowanie). */
const ZAKRES_DANYCH = {
  zgody: true, dostarczenia: true, instalator: { select: { nazwa: true } }, zgloszenie: true, przydzialy: true, pliki: { where: { usunieto: null } },
  instalacja: { include: { przypomnienia: true, zapytaniaSerwisowe: true } },
  wniosekDotacji: { include: { dokumenty: { include: { plik: { select: { nazwa: true, usunieto: true } } } } } },
  opinia: true, wnioskiFinansowania: true, zamowienieKlienta: true,
} as const;

/** Wyszukanie zapytań osoby po telefonie albo e-mailu (żądanie dostępu / usunięcia danych). */
export async function zapytaniaOsoby(fraza: string) {
  const f = fraza.trim();
  if (!f) return [];
  const email = f.includes("@") ? f.toLowerCase() : null;
  const tel = email ? null : normalizujTelefon(f);
  if (!email && !/^\d{9}$/.test(tel ?? "")) return [];
  return db().zapytanie.findMany({
    where: email ? { email: { equals: email, mode: "insensitive" } } : { telefon: tel! },
    orderBy: { utworzono: "asc" },
    include: ZAKRES_DANYCH,
  });
}

/** Zapisy na poradnik i e-maile wysłane na adres (tylko gdy osobę wskazano e-mailem). */
async function daneEmailowe(fraza: string) {
  const email = fraza.includes("@") ? fraza.trim().toLowerCase() : null;
  if (!email) return { poradnik: [], emaile: [] };
  const [poradnik, emaile] = await Promise.all([
    db().odbiorcaPoradnika.findMany({ where: { email }, include: { zgody: true } }),
    db().wiadomoscEmail.findMany({ where: { do: email }, select: { id: true, temat: true, szablon: true, utworzono: true, status: true } }),
  ]);
  return { poradnik, emaile };
}

type ZapytanieZDanymi = Prisma.ZapytanieGetPayload<{ include: typeof ZAKRES_DANYCH }>;

function mapujZapytanie(z: ZapytanieZDanymi) {
  return {
      numer: z.numer, utworzono: z.utworzono, status: z.status, zanonimizowano: z.zanonimizowano,
      daneKontaktowe: { imie: z.imie, telefon: z.telefon, email: z.email },
      lokalizacja: { kodPocztowy: z.kodPocztowy, wojewodztwo: z.wojewodztwo, powiat: z.powiat },
      daneDomu: z.daneDomu, wynikDoboru: z.wynikDoboru, urzadzenie: { kategoria: z.kategoria, produkt: z.produktSlug, wersja: z.wersja },
      termin: z.termin, zrodlo: z.zrodlo, adresIp: z.ip,
      zgody: z.zgody.map((g) => ({ rodzaj: g.rodzaj, udzielona: g.udzielona, wersjaTresci: g.wersjaTresci, kiedy: g.kiedy, formularz: g.formularz })),
      // Komu przekazano dane (odbiorcy w rozumieniu art. 15 ust. 1 lit. c).
      odbiorcy: [...new Set(z.dostarczenia.filter((d) => d.status === "DOSTARCZONE" || d.status === "MAIL_AWARYJNY").map((d) => d.cel === "piecomat" ? "CRM Piecomat" : d.cel === "nadzor" ? "nadzór Piecomat" : `instalator ${d.cel}`))],
      instalator: z.instalator?.nazwa ?? null,
      pliki: z.pliki.map((p) => ({ nazwa: p.nazwa, typ: p.typ, rozmiar: p.rozmiar, przeslano: p.utworzono, status: p.status })),
    montaz: z.instalacja ? {
      urzadzenie: z.instalacja.urzadzenie, numerSeryjny: z.instalacja.numerSeryjny, dataMontazu: z.instalacja.dataMontazu, ostatniPrzeglad: z.instalacja.ostatniPrzeglad,
      przypomnieniaWylaczone: z.instalacja.przypomnieniaWylaczone,
      przypomnienia: z.instalacja.przypomnienia.map((p) => ({ terminPrzegladu: p.terminPrzegladu, numer: p.numer, kanal: p.kanal, wyslano: p.wyslano })),
      zapytaniaSerwisowe: z.instalacja.zapytaniaSerwisowe.map((s) => ({ terminPrzegladu: s.terminPrzegladu, status: s.status, umowiono: s.umowiono, wykonano: s.wykonano, utworzono: s.utworzono })),
    } : null,
    wniosekDotacji: z.wniosekDotacji ? {
      program: z.wniosekDotacji.program, scenariusz: z.wniosekDotacji.scenariusz, etap: z.wniosekDotacji.etap, terminUzupelnienia: z.wniosekDotacji.terminUzupelnienia,
      uwagi: z.wniosekDotacji.uwagi, dokumenty: z.wniosekDotacji.dokumenty.map((d) => ({ pozycja: d.klucz, plik: d.plik.nazwa, dodano: d.utworzono, usunieto: d.plik.usunieto })),
    } : null,
    opinia: z.opinia ? { ocena: z.opinia.ocena, komentarz: z.opinia.komentarz, status: z.opinia.status, wystawiono: z.opinia.utworzono, odpowiedzInstalatora: z.opinia.odpowiedz } : null,
    wnioskiFinansowania: z.wnioskiFinansowania.map((w) => ({ partner: w.partner, kwotaGrosze: w.kwotaGrosze, okresMies: w.okresMies, status: w.status, kiedy: w.utworzono })),
    zamowienie: z.zamowienieKlienta ? {
      numer: z.zamowienieKlienta.numer, status: z.zamowienieKlienta.status, kwotaBruttoGrosze: z.zamowienieKlienta.kwotaBruttoGrosze, konsument: z.zamowienieKlienta.konsument,
      dostawa: { odbiorca: z.zamowienieKlienta.odbiorca, ulica: z.zamowienieKlienta.ulica, kodPocztowy: z.zamowienieKlienta.kodPocztowy, miejscowosc: z.zamowienieKlienta.miejscowosc, telefon: z.zamowienieKlienta.telefon, email: z.zamowienieKlienta.email },
      regulaminWersja: z.zamowienieKlienta.regulaminWersja, regulaminZaakceptowano: z.zamowienieKlienta.regulaminZaakceptowano, adresIp: z.zamowienieKlienta.ip,
      dostarczono: z.zamowienieKlienta.dostarczono, odstapiono: z.zamowienieKlienta.odstapiono, utworzono: z.zamowienieKlienta.utworzono,
    } : null,
  };
}

/** Eksport danych jednego zapytania – dla klienta ze strefy (link z tokenem dotyczy tylko tego zapytania). */
export async function eksportZapytania(id: string, kto: string) {
  const z = await db().zapytanie.findUnique({ where: { id }, include: ZAKRES_DANYCH });
  if (!z || z.zanonimizowano) return null;
  await db().logAudytu.create({ data: { akcja: "rodo.eksport", obiekt: "Zapytanie", obiektId: id, zmiany: { kto, zapytan: 1, numery: [z.numer] } } });
  return { wygenerowano: new Date().toISOString(), administrator: "Piecomat", zapytania: [mapujZapytanie(z)] };
}

/** Eksport danych osoby (art. 15 RODO) w JSON. */
export async function eksportDanych(fraza: string, kto: string) {
  const lista = await zapytaniaOsoby(fraza);
  const em = await daneEmailowe(fraza);
  const go = gdzieOfertyOsoby(fraza);
  const oferty = go ? await db().zgloszenieOferty.findMany({ where: go, include: { kategoria: { select: { nazwa: true, partner: true } }, zgody: true } }) : [];
  await db().logAudytu.create({ data: { akcja: "rodo.eksport", obiekt: "Zapytanie", zmiany: { kto, zapytan: lista.length, numery: lista.map((z) => z.numer) } } });
  return {
    wygenerowano: new Date().toISOString(),
    administrator: "Piecomat",
    zapytania: lista.map(mapujZapytanie),
    poradnik: em.poradnik.map((o) => ({ email: o.email, zapisano: o.utworzono, wyslano: o.wyslano, adresIp: o.ip, zgody: o.zgody.map((g) => ({ rodzaj: g.rodzaj, udzielona: g.udzielona, wersjaTresci: g.wersjaTresci, kiedy: g.kiedy, formularz: g.formularz })) })),
    ofertyDodatkowe: oferty.map((o) => ({
      oferta: o.kategoria.nazwa, partner: o.kategoria.partner, kiedy: o.utworzono, zanonimizowano: o.zanonimizowano,
      daneKontaktowe: { imie: o.imie, telefon: o.telefon, email: o.email, kodPocztowy: o.kodPocztowy }, adresIp: o.ip, przekazanie: o.status,
      zgody: o.zgody.map((g) => ({ rodzaj: g.rodzaj, udzielona: g.udzielona, wersjaTresci: g.wersjaTresci, kiedy: g.kiedy, formularz: g.formularz })),
    })),
    wiadomosciEmail: em.emaile.map((e) => ({ temat: e.temat, rodzaj: e.szablon, kiedy: e.utworzono, status: e.status })),
  };
}

async function anonimizujWTransakcji(tx: Prisma.TransactionClient, id: string, teraz: Date, nagrania: string[] = []) {
  const z = await tx.zapytanie.findUnique({ where: { id } });
  if (!z || z.zanonimizowano) return false;
  const p = polaPoAnonimizacji(z.zrodlo, teraz);
  await tx.zapytanie.update({ where: { id }, data: { ...p, zrodlo: p.zrodlo as Prisma.InputJsonValue } });
  await tx.zgoda.updateMany({ where: { zapytanieId: id }, data: { ip: null } });
  await tx.kodSms.deleteMany({ where: { zapytanieId: id } });
  // Treść zgłoszenia niepoprawnego zapytania może zawierać dane klienta (np. numer) – opis usuwamy, decyzja zostaje.
  await tx.zgloszenieNiepoprawne.updateMany({ where: { zapytanieId: id }, data: { opis: null } });
  // E-maile związane z zapytaniem (imię, link do zdjęć) – usuwamy ze skrzynki nadawczej.
  await tx.wiadomoscEmail.deleteMany({ where: { zapytanieId: id } });
  // Centralka: numer pośredniczący zwalniany (rekordy połączeń nie zawierają danych osobowych klienta).
  await tx.numerPosredniczacy.updateMany({ where: { zapytanieId: id, zwolniono: null }, data: { zwolniono: teraz } });
  // Połączenia pomostowe: nagrania rozmów (głos klienta) usuwane – odnośniki teraz, pliki u operatora po transakcji.
  // Opis „kontaktu straconego” może zawierać dane klienta; token pytania „Czy instalator był?” unieważniony.
  nagrania.push(...(await usunNagraniaZapytania(tx, id, teraz)));
  await tx.wynikKontaktu.updateMany({ where: { zapytanieId: id }, data: { opis: null, ankietaSkrot: null } });
  // Faza D: komentarze i odpowiedzi w opiniach (ocena zostaje jako statystyka), wnioski finansowe, numer seryjny,
  // notatki serwisowe i uwagi wniosku. Przypomnienia wyłączone na stałe. Pliki wniosku usuwa usunPlikiZapytania.
  await tx.opinia.updateMany({ where: { zapytanieId: id }, data: { komentarz: null, odpowiedz: null } });
  await tx.wniosekFinansowania.deleteMany({ where: { zapytanieId: id } });
  await tx.instalacja.updateMany({ where: { zapytanieId: id }, data: { numerSeryjny: null, przypomnieniaWylaczone: teraz } });
  await tx.zapytanieSerwisowe.updateMany({ where: { instalacja: { zapytanieId: id } }, data: { notatka: null } });
  await tx.wniosekDotacji.updateMany({ where: { zapytanieId: id }, data: { uwagi: null, odhaczone: Prisma.DbNull } });
  // Etap 15: dane dostawy i kontaktowe w zamówieniu klienta (kwoty, statusy i księga zostają – rozliczenia;
  // zakres przechowywania dokumentów sprzedaży do potwierdzenia przez prawnika / księgową).
  await tx.zamowienieKlienta.updateMany({ where: { zapytanieId: id }, data: { odbiorca: null, ulica: null, kodPocztowy: null, miejscowosc: null, telefon: null, email: null, ip: null } });
  await tx.zamowienieHurtowni.updateMany({ where: { zapytanieId: id }, data: { adresDostawy: Prisma.DbNull } });
  // Unieważnienie wszystkich wydanych linków do strefy klienta (token niesie wersję).
  await tx.zapytanie.update({ where: { id }, data: { wersjaTokenuStrefy: { increment: 1 } } });
  return true;
}

/** Usunięcie danych na żądanie (art. 17): anonimizacja wszystkich zapytań osoby. */
export async function anonimizujOsobe(fraza: string, kto: string, podstawa: string) {
  const lista = await zapytaniaOsoby(fraza);
  const teraz = new Date();
  let ile = 0;
  for (const z of lista) {
    const nagrania: string[] = [];
    await db().$transaction(async (tx) => {
      if (await anonimizujWTransakcji(tx, z.id, teraz, nagrania)) ile++;
      await tx.logAudytu.create({ data: { akcja: "rodo.anonimizacja.zadanie", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto, podstawa, numer: z.numer } } });
    });
    await usunPlikiZapytania(z.id, teraz); // pliki na dysku – poza transakcją bazy; nieusunięte dokończy retencja
    await usunNagraniaUOperatora(nagrania);
  }
  const go = gdzieOfertyOsoby(fraza);
  if (go) await anonimizujOferty(go, teraz);
  // Zapisy na poradnik i skrzynka nadawcza dla adresu e-mail.
  if (fraza.includes("@")) {
    const email = fraza.trim().toLowerCase();
    await anonimizujPoradnik({ email }, teraz);
    await db().wiadomoscEmail.deleteMany({ where: { do: email } });
  }
  const odbiorcy = [...new Set(lista.flatMap((z) => z.dostarczenia.filter((d) => d.cel && d.cel !== "piecomat" && d.cel !== "nadzor").map((d) => d.cel!)))];
  const firmy = await db().instalator.findMany({ where: { id: { in: odbiorcy } }, select: { nazwa: true } });
  return { ile, numery: lista.map((z) => z.numer), odbiorcy: firmy.map((f) => f.nazwa) };
}

/** Zgłoszenia ofert dodatkowych (15f) osoby wskazanej telefonem albo e-mailem. */
function gdzieOfertyOsoby(fraza: string) {
  const f = fraza.trim();
  if (f.includes("@")) return { email: { equals: f.toLowerCase(), mode: "insensitive" as const } };
  const tel = normalizujTelefon(f);
  return /^\d{9}$/.test(tel) ? { telefon: tel } : null;
}

async function anonimizujOferty(gdzie: Prisma.ZgloszenieOfertyWhereInput, teraz: Date): Promise<number> {
  const lista = await db().zgloszenieOferty.findMany({ where: { ...gdzie, zanonimizowano: null }, select: { id: true } });
  for (const o of lista) {
    await db().$transaction([
      db().zgloszenieOferty.update({ where: { id: o.id }, data: { imie: "", telefon: "", email: null, kodPocztowy: null, ip: null, zanonimizowano: teraz } }),
      db().zgoda.updateMany({ where: { zgloszenieOfertyId: o.id }, data: { ip: null } }),
    ]);
  }
  return lista.length;
}

async function anonimizujPoradnik(gdzie: { email?: string; utworzono?: { lt: Date } }, teraz: Date): Promise<number> {
  const lista = await db().odbiorcaPoradnika.findMany({ where: { ...gdzie, zanonimizowano: null }, select: { id: true } });
  for (const o of lista) {
    await db().$transaction([
      db().odbiorcaPoradnika.update({ where: { id: o.id }, data: { email: "", ip: null, zanonimizowano: teraz } }),
      db().zgoda.updateMany({ where: { odbiorcaPoradnikaId: o.id }, data: { ip: null } }),
    ]);
  }
  return lista.length;
}

/** Zapytania zanonimizowane, które wciąż mają pliki bez znacznika usunięcia. */
export async function zapytaniaZPlikamiDoUsuniecia(limit: number): Promise<string[]> {
  const pliki = await db().plik.findMany({
    where: { usunieto: null, zapytanieId: { not: null }, zapytanie: { zanonimizowano: { not: null } } },
    select: { zapytanieId: true }, distinct: ["zapytanieId"], take: limit,
  });
  return pliki.map((p) => p.zapytanieId!).filter(Boolean);
}

/** Uruchamiane z crona: anonimizacja i usuwanie danych po upływie okresów przechowywania. */
export async function wykonajRetencje(teraz = new Date(), limit = 500) {
  const u = await wczytajRetencje();
  const wynik = { zanonimizowane: 0, usunietePliki: 0, bledyPlikow: 0, usunieteDostarczenia: 0, usunieteKodySms: 0, usunieteEmaile: 0, zanonimizowanyPoradnik: 0, zanonimizowaneOferty: 0 };
  const dodajPliki = (w: { usuniete: number; bledy: number }) => { wynik.usunietePliki += w.usuniete; wynik.bledyPlikow += w.bledy; };
  const gZap = granica(teraz, u.zapytaniaMies, "mies");
  if (gZap) {
    const stare = await db().zapytanie.findMany({ where: { utworzono: { lt: gZap }, zanonimizowano: null }, select: { id: true }, take: limit });
    for (const z of stare) {
      const nagrania: string[] = [];
      await db().$transaction(async (tx) => { if (await anonimizujWTransakcji(tx, z.id, teraz, nagrania)) wynik.zanonimizowane++; });
      await usunNagraniaUOperatora(nagrania);
      dodajPliki(await usunPlikiZapytania(z.id, teraz));
    }
    // Zgłoszenia ofert dodatkowych – ten sam okres co zapytania.
    wynik.zanonimizowaneOferty = await anonimizujOferty({ utworzono: { lt: gZap } }, teraz);
  }
  // Zapytania już zanonimizowane, których pliki zostały (np. błąd dysku przy poprzedniej próbie albo anonimizacja sprzed plików).
  for (const id of await zapytaniaZPlikamiDoUsuniecia(limit)) dodajPliki(await usunPlikiZapytania(id, teraz));
  const gDost = granica(teraz, u.dostarczeniaMies, "mies");
  if (gDost) wynik.usunieteDostarczenia = (await db().dostarczenie.deleteMany({ where: { kiedy: { lt: gDost }, status: { in: ["DOSTARCZONE", "BLAD", "MAIL_AWARYJNY"] } } })).count;
  const gSms = granica(teraz, u.kodySmsDni, "dni");
  if (gSms) wynik.usunieteKodySms = (await db().kodSms.deleteMany({ where: { wygasa: { lt: gSms } } })).count;
  const gEmail = granica(teraz, u.emaileMies ?? null, "mies");
  if (gEmail) wynik.usunieteEmaile = (await db().wiadomoscEmail.deleteMany({ where: { utworzono: { lt: gEmail } } })).count;
  const gPor = granica(teraz, u.poradnikMies ?? null, "mies");
  if (gPor) wynik.zanonimizowanyPoradnik = await anonimizujPoradnik({ utworzono: { lt: gPor } }, teraz);
  if (Object.values(wynik).some((v) => v > 0)) {
    await db().logAudytu.create({ data: { akcja: "rodo.retencja", obiekt: "Konfiguracja", obiektId: KLUCZ_RETENCJI, zmiany: { kto: "system", ...wynik } } });
  }
  return wynik;
}

/** Żądania usunięcia zgłoszone przez klientów w strefie klienta (ostatnie 90 dni) z numerami zapytań. */
export async function zadaniaKlientow(teraz = new Date()) {
  const zadania = await db().logAudytu.findMany({ where: { akcja: "rodo.zadanie.klienta", kiedy: { gte: new Date(teraz.getTime() - 90 * 86_400_000) } }, orderBy: { kiedy: "desc" }, take: 50 });
  const ids = zadania.map((x) => x.obiektId).filter((x): x is string => !!x);
  const zZadan = ids.length ? await db().zapytanie.findMany({ where: { id: { in: ids } }, select: { id: true, numer: true, zanonimizowano: true } }) : [];
  return { zadania, zZadan };
}
