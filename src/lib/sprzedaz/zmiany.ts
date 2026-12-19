import type { Prisma } from "@/generated/prisma/client";
import { zapiszZdarzenieCrm } from "./crm";
import { zablokujZamowienie } from "./ksiega";
import { wpisHistorii, type StatusZamowieniaKlienta } from "./reguly";

type Tx = Prisma.TransactionClient;

/**
 * Zmiana statusu zamówienia klienta w transakcji: blokada wiersza, warunek na status wyjściowy, wpis historii
 * (kto, kiedy, co), log audytu i zdarzenie CRM (outbox). Zwraca false, gdy status wyjściowy się nie zgadza.
 */
export async function zmienStatusKlientaTx(tx: Tx, o: {
  zamowienieId: string; z: StatusZamowieniaKlienta[]; na: StatusZamowieniaKlienta; kto: string; uwaga?: string;
  dane?: Prisma.ZamowienieKlientaUpdateInput; teraz?: Date;
}): Promise<{ zmieniono: boolean; przed: StatusZamowieniaKlienta | null }> {
  await zablokujZamowienie(tx, o.zamowienieId);
  const zam = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: o.zamowienieId }, select: { status: true, historia: true } });
  if (!o.z.includes(zam.status)) return { zmieniono: false, przed: zam.status };
  const teraz = o.teraz ?? new Date();
  const historia = [...((Array.isArray(zam.historia) ? zam.historia : []) as unknown[]), wpisHistorii(o.na, o.kto, o.uwaga?.trim() || undefined, teraz)];
  await tx.zamowienieKlienta.update({ where: { id: o.zamowienieId }, data: { ...o.dane, status: o.na, historia: historia as Prisma.InputJsonValue } });
  await tx.logAudytu.create({ data: { akcja: "zamowienieKlienta.status", obiekt: "ZamowienieKlienta", obiektId: o.zamowienieId, zmiany: { kto: o.kto, przed: zam.status, po: o.na, uwaga: o.uwaga?.trim() || null } } });
  await zapiszZdarzenieCrm(tx, { rodzaj: "zamowienie.status", zamowienieId: o.zamowienieId, klucz: `zamowienie:${o.zamowienieId}:status:${historia.length}:${o.na}`, szczegoly: { przed: zam.status.toLowerCase(), po: o.na.toLowerCase(), kto: o.kto.startsWith("klient") ? "klient" : "piecomat" }, teraz });
  return { zmieniono: true, przed: zam.status };
}
