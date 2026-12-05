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
import { instalatorWidoczny } from "./os";
import { WAZNOSC_LINKU_STREFY_DNI, tokenStrefy, zapytanieZTokenuStrefy } from "./token";

/** Zapytanie z tokenu strefy; null dla nieważnego tokenu i dla danych usuniętych (RODO). */
export async function zapytanieStrefy(token: string) {
  const id = await zapytanieZTokenuStrefy(token);
  if (!id) return null;
  const z = await db().zapytanie.findUnique({ where: { id }, select: { id: true, zanonimizowano: true } });
  return z && !z.zanonimizowano ? z.id : null;
}

/** Wszystko, co klient widzi w strefie. Dane instalatora dopiero po przyjęciu zapytania. */
export async function daneStrefy(zapytanieId: string) {
  const z = await db().zapytanie.findUnique({
    where: { id: zapytanieId },
    include: {
      instalator: { select: { id: true, nazwa: true, telefon: true, email: true } },
      pliki: { where: { usunieto: null }, orderBy: { utworzono: "asc" }, select: { id: true, nazwa: true, rodzaj: true, status: true, utworzono: true, notatka: true } },
      zgody: true,
      instalacja: { include: { zapytanie: { include: { zgody: true } }, przypomnienia: true, zapytaniaSerwisowe: true } },
      wniosekDotacji: { include: { dokumenty: { where: { plik: { usunieto: null } }, include: { plik: { select: { nazwa: true, status: true } } } } } },
      opinia: true,
      wnioskiFinansowania: { orderBy: { utworzono: "desc" }, take: 5 },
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
    ? sredniaPubliczna(await db().opinia.findMany({ where: { instalatorId: z.instalator!.id, status: "ZATWIERDZONA" }, select: { ocena: true, status: true } }), moduly.opinie)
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

/**
 * Nowy link do strefy na e-mail podany przy zapytaniu. Odpowiedź zawsze ta sama (nie zdradza, czy numer i adres pasują).
 * Limit: 3 prośby na zapytanie na godzinę.
 */
export async function wyslijNowyLink(numer: string, email: string): Promise<void> {
  const n = numer.trim().toUpperCase().slice(0, 40), e = email.trim().toLowerCase().slice(0, 120);
  if (!n || !e) return;
  const z = await db().zapytanie.findUnique({ where: { numer: n }, select: { id: true, numer: true, email: true, zanonimizowano: true } });
  if (!z || z.zanonimizowano || !z.email || z.email.toLowerCase() !== e) return;
  const ile = await db().logAudytu.count({ where: { akcja: "strefa.nowyLink", obiektId: z.id, kiedy: { gte: new Date(Date.now() - 3600_000) } } });
  if (ile >= 3) return;
  await db().logAudytu.create({ data: { akcja: "strefa.nowyLink", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto: "klient" } } });
  const t = nowyLinkStrefy({ numer: z.numer, link: `${adresStrony()}/strefa-klienta/${await tokenStrefy(z.id)}`, waznyDni: WAZNOSC_LINKU_STREFY_DNI });
  await wyslijEmail({ ...t, do: z.email, zapytanieId: z.id }).catch(() => null);
}

/** Żądanie usunięcia danych ze strefy: rejestrujemy je dla nadzoru (link mógł zostać przekazany dalej – bez natychmiastowego usunięcia). */
export async function zglosUsuniecie(zapytanieId: string) {
  const juz = await db().logAudytu.findFirst({ where: { akcja: "rodo.zadanie.klienta", obiektId: zapytanieId, kiedy: { gte: new Date(Date.now() - 86_400_000) } } });
  if (juz) return;
  await db().logAudytu.create({ data: { akcja: "rodo.zadanie.klienta", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient", rodzaj: "usuniecie" } } });
}
