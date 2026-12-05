import "server-only";
import { db } from "@/lib/db";
import { wczytajModuly } from "@/lib/moduly/serwer";
import { stanPrzegladu } from "@/lib/przeglady/serwer";
import { aktualnaZgoda } from "@/lib/przeglady/reguly";
import { checklista, type Odhaczone } from "@/lib/wnioski/reguly";
import { modulWidoczny } from "@/lib/finansowanie/reguly";
import { mozeWystawic, sredniaPubliczna } from "@/lib/opinie/reguly";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { nowyLinkStrefy } from "@/lib/email/szablony";
import { limitDlaIp } from "@/lib/ip";
import { instalatorWidoczny } from "./os";
import { WAZNOSC_LINKU_STREFY_DNI, tokenStrefy, zapytanieZTokenuStrefy } from "./token";

/** Zapytanie z tokenu strefy; null dla nieważnego tokenu i dla danych usuniętych (RODO). */
export async function zapytanieStrefy(token: string) {
  const t = await zapytanieZTokenuStrefy(token);
  if (!t) return null;
  const z = await db().zapytanie.findUnique({ where: { id: t.zid }, select: { id: true, zanonimizowano: true, wersjaTokenuStrefy: true } });
  // Token starszej wersji (np. sprzed anonimizacji) jest nieważny.
  return z && !z.zanonimizowano && z.wersjaTokenuStrefy === t.wersja ? z.id : null;
}

/** Wszystko, co klient widzi w strefie. Dane instalatora dopiero po przyjęciu zapytania. */
export async function daneStrefy(zapytanieId: string) {
  const z = await db().zapytanie.findUnique({
    where: { id: zapytanieId },
    include: {
      instalator: { select: { id: true, nazwa: true, telefon: true, email: true } },
      pliki: { where: { usunieto: null, rodzaj: "zdjecie" }, orderBy: { utworzono: "asc" }, select: { id: true, nazwa: true, rodzaj: true, status: true, utworzono: true, notatka: true } },
      zgody: true,
      instalacja: { include: { zapytanie: { include: { zgody: true } }, przypomnienia: true, zapytaniaSerwisowe: true } },
      wniosekDotacji: { include: { dokumenty: { where: { plik: { usunieto: null } }, include: { plik: { select: { nazwa: true, status: true } } } } } },
      opinia: true,
      wnioskiFinansowania: { orderBy: { utworzono: "desc" }, take: 5 },
      zamowienieKlienta: { select: { numer: true, status: true, kwotaBruttoGrosze: true } },
    },
  });
  if (!z || z.zanonimizowano) return null;
  const moduly = await wczytajModuly();
  const przeglad = z.instalacja ? await stanPrzegladu(z.instalacja, moduly.przeglady) : null;
  const wn = z.wniosekDotacji;
  const dokumentyWniosku = wn ? wn.dokumenty.filter((d) => d.plik.status !== "CZERWONY") : [];
  const listaKlienta = wn ? checklista(moduly.wnioski, wn.scenariusz, "wszystko", dokumentyWniosku, wn.odhaczone as Odhaczone | null) : null;
  const widacInstalatora = instalatorWidoczny(z.status) && !!z.instalator;
  const ocena = widacInstalatora && moduly.opinie.wlaczony
    ? sredniaPubliczna(await db().opinia.findMany({ where: { instalatorId: z.instalator!.id, status: "ZATWIERDZONA", demo: false }, select: { ocena: true, status: true, demo: true } }), moduly.opinie)
    : null;
  return {
    z, moduly, przeglad, listaKlienta, dokumentyWniosku, ocena,
    instalator: widacInstalatora ? z.instalator : null,
    zdjecia: z.pliki.filter((p) => p.rodzaj === "zdjecie"),
    zgodaPrzeglady: aktualnaZgoda(z.zgody, "przypomnienia_przeglady"),
    mozeOpinie: mozeWystawic({ status: z.status, maInstalacje: !!z.instalacja, maOpinie: !!z.opinia, zanonimizowano: false }, moduly.opinie).ok,
    finansowanie: modulWidoczny(moduly.finansowanie),
  };
}

/** Techniczne limity przeciw nadużyciom (jak przy zgłoszeniach firm): prośby z jednego IP i bez IP na godzinę, na zapytanie na godzinę. */
export const LIMIT_NOWEGO_LINKU_Z_IP_NA_GODZ = 5;
export const LIMIT_NOWEGO_LINKU_BEZ_IP_NA_GODZ = 30;
export const LIMIT_NOWEGO_LINKU_NA_ZAPYTANIE_NA_GODZ = 3;

/**
 * Nowy link do strefy na e-mail podany przy zapytaniu. Odpowiedź zawsze ta sama (nie zdradza, czy numer i adres pasują).
 * Limity (na IP i na zapytanie) liczone w transakcji pod blokadą doradczą (pg_advisory_xact_lock) – równoległe
 * prośby nie przekroczą limitu. Zwraca true, gdy e-mail został wysłany.
 */
export async function wyslijNowyLink(numer: string, email: string, ip: string | null = null, teraz = new Date()): Promise<boolean> {
  const n = numer.trim().toUpperCase().slice(0, 40), e = email.trim().toLowerCase().slice(0, 120);
  if (!n || !e) return false;
  const lim = limitDlaIp(ip, { naIp: LIMIT_NOWEGO_LINKU_Z_IP_NA_GODZ, globalnyBezIp: LIMIT_NOWEGO_LINKU_BEZ_IP_NA_GODZ });
  const godzine = new Date(teraz.getTime() - 3600_000);
  const z = await db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`strefa.nowyLink.ip:${lim.klucz}`}))`;
    const zIp = await tx.logAudytu.count({ where: { akcja: "strefa.nowyLink.prosba", kiedy: { gte: godzine }, zmiany: { path: ["ipKlucz"], equals: lim.klucz } } });
    if (zIp >= lim.limit) return null;
    await tx.logAudytu.create({ data: { akcja: "strefa.nowyLink.prosba", obiekt: "Zapytanie", zmiany: { kto: "klient", ipKlucz: lim.klucz } } });
    const z = await tx.zapytanie.findUnique({ where: { numer: n }, select: { id: true, numer: true, email: true, zanonimizowano: true, wersjaTokenuStrefy: true } });
    if (!z || z.zanonimizowano || !z.email || z.email.toLowerCase() !== e) return null;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`strefa.nowyLink:${z.id}`}))`;
    const ile = await tx.logAudytu.count({ where: { akcja: "strefa.nowyLink", obiektId: z.id, kiedy: { gte: godzine } } });
    if (ile >= LIMIT_NOWEGO_LINKU_NA_ZAPYTANIE_NA_GODZ) return null;
    await tx.logAudytu.create({ data: { akcja: "strefa.nowyLink", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto: "klient" } } });
    return z;
  });
  if (!z) return false;
  const t = nowyLinkStrefy({ numer: z.numer, link: `${adresStrony()}/strefa-klienta/${await tokenStrefy(z.id, z.wersjaTokenuStrefy)}`, waznyDni: WAZNOSC_LINKU_STREFY_DNI });
  await wyslijEmail({ ...t, do: z.email!, zapytanieId: z.id }).catch(() => null);
  return true;
}

/** Żądanie usunięcia danych ze strefy: rejestrujemy je dla nadzoru (link mógł zostać przekazany dalej – bez natychmiastowego usunięcia). */
export async function zglosUsuniecie(zapytanieId: string) {
  const juz = await db().logAudytu.findFirst({ where: { akcja: "rodo.zadanie.klienta", obiektId: zapytanieId, kiedy: { gte: new Date(Date.now() - 86_400_000) } } });
  if (juz) return;
  await db().logAudytu.create({ data: { akcja: "rodo.zadanie.klienta", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient", rodzaj: "usuniecie" } } });
}
