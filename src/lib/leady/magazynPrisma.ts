import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { TypZapytania } from "@/generated/prisma/enums";
import type { Dostarczenie, Magazyn, TypZapytaniaLeada, ZapisaneZapytanie } from "@/lib/leady/typy";

type Rekord = Prisma.ZapytanieGetPayload<{ include: { zgody: true } }>;

const TYP_Z_BAZY: Record<TypZapytania, TypZapytaniaLeada> = { WYCENA: "wycena", OGLEDZINY: "ogledziny", SPRAWDZENIE_OFERTY: "sprawdzenie_oferty" };
export const TYP_DO_BAZY: Record<TypZapytaniaLeada, TypZapytania> = { wycena: "WYCENA", ogledziny: "OGLEDZINY", sprawdzenie_oferty: "SPRAWDZENIE_OFERTY" };

const naZapisane = (r: Rekord): ZapisaneZapytanie => ({
  id: r.id, numer: r.numer, status: r.status, instalatorId: r.instalatorId, utworzono: r.utworzono,
  imie: r.imie, telefon: r.telefon, email: r.email, kodPocztowy: r.kodPocztowy, wojewodztwo: r.wojewodztwo, powiat: r.powiat,
  gmina: r.gminaId, kategoria: r.kategoria, produktSlug: r.produktSlug, wersja: r.wersja, termin: r.termin,
  daneDomu: (r.daneDomu ?? {}) as Record<string, unknown>, wynikDoboru: (r.wynikDoboru ?? null) as Record<string, unknown> | null,
  bom: (r.bom ?? null) as unknown[] | null, wycena: (r.wycena ?? null) as ZapisaneZapytanie["wycena"],
  zrodlo: (r.zrodlo ?? {}) as Record<string, string>, ip: null,
  typZapytania: TYP_Z_BAZY[r.typZapytania], mocKw: r.mocKw, dotacja: (r.dotacja ?? null) as ZapisaneZapytanie["dotacja"],
  wiadomosc: r.wiadomosc, kwotaOfertyBrutto: r.kwotaOfertyBrutto, przebiegLejka: r.przebiegLejka,
  atrybucja: (r.atrybucja ?? null) as Record<string, string> | null,
  zgody: r.zgody.map((g) => ({ rodzaj: g.rodzaj, udzielona: g.udzielona, wersjaTresci: g.wersjaTresci })),
});

const naDostarczenie = (d: Dostarczenie | (Omit<Dostarczenie, "status"> & { status: string })): Dostarczenie => ({
  id: d.id, zapytanieId: d.zapytanieId, kanal: d.kanal, cel: d.cel, status: d.status as Dostarczenie["status"], proby: d.proby,
  kluczIdempotencji: d.kluczIdempotencji, odpowiedz: d.odpowiedz, czasMs: d.czasMs, nastepnaProba: d.nastepnaProba,
});

export function magazynPrisma(): Magazyn {
  const p = db();
  return {
    async znajdzDuplikat(telefon, od) {
      const r = await p.zapytanie.findFirst({ where: { telefon, utworzono: { gte: od } }, include: { zgody: true }, orderBy: { utworzono: "desc" } });
      return r ? naZapisane(r) : null;
    },
    async nastepnyNumer(rok) {
      const [{ nextval }] = await p.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('zapytanie_numer_seq')`;
      return `PCM-${rok}-${String(nextval).padStart(5, "0")}`;
    },
    async utworzZapytanie(z) {
      const r = await p.zapytanie.create({
        data: {
          numer: z.numer, status: z.status as Rekord["status"], imie: z.imie, telefon: z.telefon, email: z.email, kodPocztowy: z.kodPocztowy,
          wojewodztwo: z.wojewodztwo, powiat: z.powiat, gminaId: z.gmina, kategoria: z.kategoria, produktSlug: z.produktSlug, wersja: z.wersja,
          termin: z.termin, daneDomu: z.daneDomu as Prisma.InputJsonValue, wynikDoboru: (z.wynikDoboru ?? undefined) as Prisma.InputJsonValue | undefined,
          bom: (z.bom ?? undefined) as Prisma.InputJsonValue | undefined, wycena: (z.wycena ?? undefined) as Prisma.InputJsonValue | undefined,
          zrodlo: z.zrodlo as Prisma.InputJsonValue, instalatorId: z.instalatorId, ip: z.ip,
          ryzyko: (z.ryzyko ?? undefined) as Prisma.InputJsonValue | undefined,
          typZapytania: TYP_DO_BAZY[z.typZapytania ?? "wycena"], mocKw: z.mocKw ?? null,
          dotacja: (z.dotacja ?? undefined) as Prisma.InputJsonValue | undefined, wiadomosc: z.wiadomosc ?? null,
          kwotaOfertyBrutto: z.kwotaOfertyBrutto ?? null, przebiegLejka: z.przebiegLejka ?? null,
          atrybucja: (z.atrybucja ?? undefined) as Prisma.InputJsonValue | undefined,
          zgody: { create: z.zgody.map((g) => ({ ...g, ip: z.ip, formularz: "zapytanie" })) },
        },
        include: { zgody: true },
      });

      return naZapisane(r);
    },
    async pobierzZapytanie(id) {
      const r = await p.zapytanie.findUnique({ where: { id }, include: { zgody: true } });
      return r ? naZapisane(r) : null;
    },
    async ustawStatus(id, status) {
      await p.zapytanie.update({ where: { id }, data: { status: status as Rekord["status"] } });
    },
    async utworzDostarczenie(d) {
      return naDostarczenie(await p.dostarczenie.create({ data: d }));
    },
    async zaktualizujDostarczenie(id, z) {
      const { status, proby, odpowiedz, czasMs, nastepnaProba } = z;
      return naDostarczenie(await p.dostarczenie.update({ where: { id }, data: { status, proby, odpowiedz, czasMs, nastepnaProba } }));
    },
    async doWyslania(teraz, limit) {
      const r = await p.dostarczenie.findMany({ where: { status: "PONAWIANE", nastepnaProba: { lte: teraz } }, take: limit, orderBy: { nastepnaProba: "asc" } });
      return r.map(naDostarczenie);
    },
  };
}
