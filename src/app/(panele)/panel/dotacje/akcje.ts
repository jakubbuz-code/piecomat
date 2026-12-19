"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { kategorie } from "@/lib/demo/katalog";
import { PROGRAM, parsujDaneReguly } from "@/lib/dotacje/reguly";
import { daneRegulyZFormularza, okresZPol, polaZFormData } from "@/lib/dotacje/formularz";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const takieSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const czas = (d: Date | null) => d?.getTime() ?? null;

/** Zapis reguł Czyste Powietrze: zawsze nowa wersja (wersja + 1), bez nadpisywania historii, z wpisem w LogAudytu. */
export async function zapiszReguleDotacji(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const p = polaZFormData(f);
  const dane = daneRegulyZFormularza(p, kategorie);
  if (!dane.ok) return { blad: dane.blad };
  const okres = okresZPol(p);
  if (!okres.ok) return { blad: okres.blad };
  const notatka = (p.notatka ?? "").trim().slice(0, 500) || null;

  try {
    const wersja = await db().$transaction(async (tx) => {
      const ostatnia = await tx.regulaDotacji.findFirst({ where: { program: PROGRAM }, orderBy: { wersja: "desc" } });
      if (ostatnia && takieSame(parsujDaneReguly(ostatnia.dane), dane.wartosc)
        && czas(ostatnia.obowiazujeOd) === czas(okres.wartosc.obowiazujeOd) && czas(ostatnia.obowiazujeDo) === czas(okres.wartosc.obowiazujeDo)) {
        return null;
      }
      const nowa = await tx.regulaDotacji.create({
        data: {
          program: PROGRAM, wersja: (ostatnia?.wersja ?? 0) + 1, dane: dane.wartosc as Prisma.InputJsonValue,
          obowiazujeOd: okres.wartosc.obowiazujeOd, obowiazujeDo: okres.wartosc.obowiazujeDo, zatwierdzil: s.email, notatka,
        },
      });
      await tx.logAudytu.create({
        data: {
          akcja: "dotacje.nowaWersja", obiekt: "RegulaDotacji", obiektId: nowa.id, uzytkownikId: s.uid,
          zmiany: { kto: s.email, wersja: nowa.wersja, poprzedniaWersja: ostatnia?.wersja ?? null, obowiazujeOd: okres.wartosc.obowiazujeOd?.toISOString() ?? null, obowiazujeDo: okres.wartosc.obowiazujeDo?.toISOString() ?? null, notatka, dane: dane.wartosc } as Prisma.InputJsonValue,
        },
      });
      return nowa.wersja;
    });
    if (wersja == null) return { ok: "Brak zmian do zapisania." };
    revalidatePath("/panel/dotacje");
    return { ok: `Zapisano wersję ${wersja}.` };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { blad: "Ktoś właśnie zapisał nową wersję – odśwież stronę i spróbuj ponownie." };
    throw e;
  }
}
