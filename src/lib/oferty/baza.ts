import type { PrismaClient } from "@/generated/prisma/client";
import { odszyfruj } from "@/lib/sekrety";
import { KLUCZ_OFERT, scalFlage } from "@/lib/moduly/flagi";
import { limitDlaIp } from "@/lib/ip";
import { trescDlaPartnera, type DaneDlaPartnera, type KanalPartnera, type WynikPrzekazania } from "./kanaly";
import { ofertyDlaWyniku, WERSJA_ZGODY_OFERTY, type KontekstOferty } from "./reguly";

/** Oferty dodatkowe (15f) – operacje na bazie. */

/** Limity techniczne ochrony formularza przed nadużyciem (na godzinę). */
export const LIMIT_OFERT_Z_IP = 5;
export const LIMIT_OFERT_BEZ_IP = 50;

export async function ofertyWlaczone(p: PrismaClient): Promise<boolean> {
  return scalFlage((await p.konfiguracja.findUnique({ where: { klucz: KLUCZ_OFERT } }))?.wartosc).wlaczony;
}

export async function ofertyDoPokazania(p: PrismaClient, c: KontekstOferty) {
  if (!(await ofertyWlaczone(p))) return [];
  const lista = await p.kategoriaOferty.findMany({ where: { aktywna: true }, select: { id: true, slug: true, nazwa: true, opis: true, partner: true, aktywna: true, pokazPrzyKategoriach: true, pokazGdyBrakOcieplenia: true, kolejnosc: true, demo: true } });
  return ofertyDlaWyniku(lista, c);
}

export interface NoweZgloszenieOferty {
  slug: string;
  imie: string;
  telefon: string;
  email: string | null;
  kodPocztowy: string | null;
  kontekst: { kategoriaDoboru: string | null; wojewodztwo: string | null };
  ip: string | null;
}

export interface ZaleznosciOfert {
  webhook: KanalPartnera;
  email: (w: { do: string; temat: string; tekst: string }) => Promise<{ ok: boolean; odpowiedz: string }>;
  teraz?: Date;
}

export type WynikZgloszenia = { ok: true; id: string; status: WynikPrzekazania["status"] } | { ok: false; blad: string };

/**
 * Zgłoszenie klienta do partnera: zapis zgody (osobna, wersjonowana, z IP i formularzem), zapis zgłoszenia, przekazanie
 * kanałem partnera (atrapa). Bez aktywnej oferty albo przy wyłączonym module – odmowa.
 */
export async function zglosOferte(p: PrismaClient, d: NoweZgloszenieOferty, zal: ZaleznosciOfert): Promise<WynikZgloszenia> {
  if (!(await ofertyWlaczone(p))) return { ok: false, blad: "Oferty dodatkowe są wyłączone." };
  const k = await p.kategoriaOferty.findUnique({ where: { slug: d.slug } });
  if (!k || !k.aktywna) return { ok: false, blad: "Ta oferta jest niedostępna." };
  const teraz = zal.teraz ?? new Date();
  const lim = limitDlaIp(d.ip, { naIp: LIMIT_OFERT_Z_IP, globalnyBezIp: LIMIT_OFERT_BEZ_IP });
  const ile = await p.zgloszenieOferty.count({ where: { ip: d.ip, utworzono: { gte: new Date(teraz.getTime() - 3600_000) } } });
  if (ile >= lim.limit) return { ok: false, blad: "Za dużo zgłoszeń. Spróbuj ponownie za godzinę." };

  const z = await p.$transaction(async (tx) => {
    const z = await tx.zgloszenieOferty.create({
      data: {
        kategoriaId: k.id, imie: d.imie, telefon: d.telefon, email: d.email, kodPocztowy: d.kodPocztowy, kontekst: d.kontekst,
        kanal: k.kanal, status: "W_KOLEJCE", ip: d.ip, utworzono: teraz, demo: k.demo,
        zgody: { create: { rodzaj: `przekazanie_partnerowi_ofert:${k.slug}`, wersjaTresci: WERSJA_ZGODY_OFERTY, udzielona: true, ip: d.ip, formularz: "oferta_dodatkowa", kiedy: teraz } },
      },
    });
    await tx.logAudytu.create({ data: { akcja: "oferta.zgloszenie", obiekt: "ZgloszenieOferty", obiektId: z.id, zmiany: { oferta: k.slug, kanal: k.kanal } } });
    return z;
  });

  const dane: DaneDlaPartnera = {
    wersja: 1, oferta: k.nazwa, klient: { imie: d.imie, telefon: d.telefon, email: d.email, kodPocztowy: d.kodPocztowy },
    kontekst: d.kontekst, zgoda: { wersja: WERSJA_ZGODY_OFERTY, kiedy: teraz.toISOString() },
  };
  let w: WynikPrzekazania;
  try {
    if (k.kanal === "webhook") {
      w = await zal.webhook.przekaz(dane, { adres: k.adres, sekret: k.sekret ? odszyfruj(k.sekret) : null });
    } else if (k.adres) {
      const t = trescDlaPartnera(dane);
      const e = await zal.email({ do: k.adres, ...t });
      w = { status: e.ok ? "ATRAPA" : "BLAD", odpowiedz: e.odpowiedz };
    } else {
      w = { status: "BLAD", odpowiedz: "brak adresu e-mail partnera" };
    }
  } catch (e) {
    w = { status: "BLAD", odpowiedz: e instanceof Error ? e.message.slice(0, 300) : "błąd kanału" };
  }
  await p.zgloszenieOferty.update({ where: { id: z.id }, data: { status: w.status, odpowiedz: w.odpowiedz } });
  return { ok: true, id: z.id, status: w.status };
}
