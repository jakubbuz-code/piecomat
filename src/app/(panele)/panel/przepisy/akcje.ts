"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { kategorie } from "@/lib/demo/katalog";
import { normalizujGmine, parsujTresc } from "@/lib/antysmog/reguly";
import { okresZPol, polaZFormData, trescZFormularza } from "@/lib/dotacje/formularz";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const GMINA = /^[\p{L} .-]{2,80}$/u;
const takieSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const czas = (d: Date | null) => d?.getTime() ?? null;

/**
 * Dodanie reguły antysmogowej (nowa grupa) albo edycja (nowa wersja w tej samej grupie – historia zostaje).
 * Województwo i gmina są stałe w obrębie grupy.
 */
export async function zapiszReguleAntysmogowa(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const p = polaZFormData(f);
  const tresc = trescZFormularza(p, kategorie);
  if (!tresc.ok) return { blad: tresc.blad };
  const okres = okresZPol(p);
  if (!okres.ok) return { blad: okres.blad };
  const grupa = (p.grupa ?? "").trim();

  try {
    const zapis = await db().$transaction(async (tx) => {
      let wojewodztwoId: string, gmina: string | null, wersja: number;
      if (grupa) {
        const ostatnia = await tx.regulaAntysmogowa.findFirst({ where: { grupa }, orderBy: { wersja: "desc" } });
        if (!ostatnia) return { blad: "Nie znaleziono reguły – odśwież stronę." };
        if (takieSame(parsujTresc(ostatnia.tresc), tresc.wartosc)
          && czas(ostatnia.obowiazujeOd) === czas(okres.wartosc.obowiazujeOd) && czas(ostatnia.obowiazujeDo) === czas(okres.wartosc.obowiazujeDo)) {
          return { ok: "Brak zmian do zapisania.", bezZmian: true };
        }
        ({ wojewodztwoId, gmina } = ostatnia);
        wersja = ostatnia.wersja + 1;
      } else {
        const woj = await tx.wojewodztwo.findUnique({ where: { id: p.wojewodztwoId ?? "" } });
        if (!woj) return { blad: "Wybierz województwo." };
        gmina = normalizujGmine(p.gmina);
        if (gmina && !GMINA.test(gmina)) return { blad: "Nazwa gminy: same litery, spacje, kropki i myślniki." };
        wojewodztwoId = woj.id;
        wersja = 1;
      }
      const nowa = await tx.regulaAntysmogowa.create({
        data: {
          grupa: grupa || randomUUID(), wersja, wojewodztwoId, gmina, tresc: tresc.wartosc as Prisma.InputJsonValue,
          obowiazujeOd: okres.wartosc.obowiazujeOd, obowiazujeDo: okres.wartosc.obowiazujeDo, zmienil: s.email,
        },
      });
      await tx.logAudytu.create({
        data: {
          akcja: grupa ? "antysmog.nowaWersja" : "antysmog.dodano", obiekt: "RegulaAntysmogowa", obiektId: nowa.id, uzytkownikId: s.uid,
          zmiany: { kto: s.email, grupa: nowa.grupa, wersja, wojewodztwoId, gmina, obowiazujeOd: okres.wartosc.obowiazujeOd?.toISOString() ?? null, obowiazujeDo: okres.wartosc.obowiazujeDo?.toISOString() ?? null, tresc: tresc.wartosc } as Prisma.InputJsonValue,
        },
      });
      return { ok: grupa ? `Zapisano wersję ${wersja}.` : "Dodano regułę.", bezZmian: false };
    });
    if ("blad" in zapis) return { blad: zapis.blad };
    if (!zapis.bezZmian) revalidatePath("/panel/przepisy");
    return { ok: zapis.ok };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { blad: "Ktoś właśnie zapisał tę regułę – odśwież stronę i spróbuj ponownie." };
    throw e;
  }
}
