import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { KanalZdarzen, ZdarzenieCrmV1 } from "@/lib/leady/typy";

/**
 * Zdarzenia zamówień dla CRM – wzorzec „outbox”: zdarzenie zapisujemy w tej samej transakcji co zmianę
 * (nic nie ginie przy awarii), a dostarczamy po zatwierdzeniu transakcji i z crona (ponawianie).
 * Bez „server-only” – testy przekazują własnego klienta bazy i kanał.
 */
type Tx = Prisma.TransactionClient;

export const MAKS_PROB_CRM = 5;
const ODSTEPY_S = [60, 300, 1800, 3600];

export async function zapiszZdarzenieCrm(tx: Tx, o: { rodzaj: string; zamowienieId: string; klucz: string; szczegoly?: Record<string, unknown>; teraz?: Date }) {
  const z = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: o.zamowienieId }, include: { zapytanie: { select: { numer: true, id: true } } } });
  const [r] = await tx.$queryRaw<{ s: bigint }[]>`SELECT COALESCE(SUM("kwotaGrosze"), 0)::bigint AS s FROM "WpisSprzedazy" WHERE "zamowienieId" = ${z.id}`;
  const dane: ZdarzenieCrmV1 = {
    wersja: 1, rodzaj: o.rodzaj, kiedy: (o.teraz ?? new Date()).toISOString(), zapytanie: z.zapytanie.numer,
    zamowienie: { numer: z.numer, status: z.status.toLowerCase(), kwotaBruttoGrosze: z.kwotaBruttoGrosze, oplaconoGrosze: Number(r?.s ?? 0) },
    szczegoly: o.szczegoly ?? {},
  };
  // Klucz unikalny: powtórzona operacja (idempotencja) nie tworzy drugiego zdarzenia.
  await tx.zdarzenieCrm.upsert({
    where: { kluczIdempotencji: o.klucz },
    update: {},
    create: { rodzaj: o.rodzaj, kanal: "crm:mock", zamowienieId: z.id, zapytanieId: z.zapytanie.id, dane: dane as unknown as Prisma.InputJsonValue, kluczIdempotencji: o.klucz },
  });
}

/** Dostarczenie zdarzeń czekających w kolejce (W_KOLEJCE / PONAWIANE z nadszedłszym terminem). */
export async function dostarczZdarzeniaCrm(k: PrismaClient, kanal: KanalZdarzen, o: { limit?: number; teraz?: Date; tylkoZamowienie?: string } = {}) {
  const teraz = o.teraz ?? new Date();
  const lista = await k.zdarzenieCrm.findMany({
    where: {
      status: { in: ["W_KOLEJCE", "PONAWIANE"] }, OR: [{ nastepnaProba: null }, { nastepnaProba: { lte: teraz } }],
      ...(o.tylkoZamowienie ? { zamowienieId: o.tylkoZamowienie } : {}),
    },
    orderBy: { utworzono: "asc" }, take: o.limit ?? 50,
  });
  const wyniki: { id: string; status: string }[] = [];
  for (const z of lista) {
    // Warunkowe „przejęcie” (proby jak w chwili odczytu) – dwa równoległe crony nie wyślą tego samego dwa razy.
    const przejete = await k.zdarzenieCrm.updateMany({ where: { id: z.id, proby: z.proby, status: z.status }, data: { proby: z.proby + 1 } });
    if (!przejete.count) continue;
    const w = await kanal.wyslij(z.dane as unknown as ZdarzenieCrmV1, { kluczIdempotencji: z.kluczIdempotencji });
    const proby = z.proby + 1;
    const status = w.ok ? "DOSTARCZONE" : proby >= MAKS_PROB_CRM ? "BLAD" : "PONAWIANE";
    await k.zdarzenieCrm.update({
      where: { id: z.id },
      data: { status, odpowiedz: w.odpowiedz.slice(0, 500), nastepnaProba: status === "PONAWIANE" ? new Date(teraz.getTime() + ODSTEPY_S[Math.min(proby - 1, ODSTEPY_S.length - 1)] * 1000) : null },
    });
    wyniki.push({ id: z.id, status });
  }
  return wyniki;
}

export const ETYKIETY_DOSTARCZENIA_CRM: Record<string, string> = {
  W_KOLEJCE: "w kolejce", DOSTARCZONE: "dostarczone", BLAD: "błąd", PONAWIANE: "ponawiane", MAIL_AWARYJNY: "mail awaryjny",
};
