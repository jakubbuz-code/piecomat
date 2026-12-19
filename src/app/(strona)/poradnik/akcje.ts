"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { wyslijEmail } from "@/lib/email/serwer";
import { poradnik } from "@/lib/email/szablony";
import { adresKlienta, limitDlaIp } from "@/lib/ip";
import { wersjeDoLogu } from "@/lib/zgody/serwer";
import { plikPoradnika } from "@/lib/tresci/plikPoradnika";
import { reklamaDoEmaila } from "@/lib/reklamy/kanaly";

export interface StanPoradnika { ok?: boolean; blad?: string; komunikat?: string; email?: string }

const schemat = z.object({ email: z.email("Podaj poprawny adres e-mail.").max(120) });
const LIMIT_Z_IP_NA_GODZ = 5;
/** Żądania bez rozpoznanego IP (brak X-Real-IP z nginx) dzielą jeden wspólny limit. */
const LIMIT_BEZ_IP_NA_GODZ = 20;
const OK = "Gotowe. Poradnik wyślemy na podany adres.";

/**
 * Lead magnet (sekcja 13): zapis adresu, log zgód (wersja treści, IP, formularz) i e-mail z poradnikiem.
 * Minimalizacja: tylko e-mail; ten sam adres w ciągu doby nie dostaje drugiej wiadomości.
 */
export async function pobierzPoradnik(_: StanPoradnika | undefined, f: FormData): Promise<StanPoradnika> {
  if (typeof f.get("strona") === "string" && f.get("strona") !== "") return { ok: true, komunikat: "Dziękujemy." };
  const email = typeof f.get("email") === "string" ? (f.get("email") as string).trim().toLowerCase() : "";
  const w = schemat.safeParse({ email });
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Niepoprawny adres e-mail.", email };
  if (!bazaDostepna()) return { ok: true, email, komunikat: "Wersja pokazowa: poradnik nie został wysłany, a adres nie został zapisany." };

  const ip = adresKlienta(await headers());
  const godzine = new Date(Date.now() - 3600_000);
  const lim = limitDlaIp(ip, { naIp: LIMIT_Z_IP_NA_GODZ, globalnyBezIp: LIMIT_BEZ_IP_NA_GODZ });
  if ((await db().odbiorcaPoradnika.count({ where: { ip: ip ?? null, utworzono: { gte: godzine } } })) >= lim.limit) {
    return { blad: "Za dużo zgłoszeń. Spróbuj za godzinę.", email };
  }
  const marketing = f.get("zgodaMarketing") === "tak";
  const niedawno = await db().odbiorcaPoradnika.findFirst({ where: { email, utworzono: { gte: new Date(Date.now() - 86400_000) }, zanonimizowano: null } });
  if (niedawno) return { ok: true, email, komunikat: OK }; // bez ujawniania, czy adres już był zapisany

  const o = await db().odbiorcaPoradnika.create({
    data: { email, ip, zgody: { create: [{ rodzaj: "marketing_email", udzielona: marketing, wersjaTresci: (await wersjeDoLogu(["marketing_email"], f)).marketing_email, ip, formularz: "poradnik" }] } },
  });
  const plik = await plikPoradnika().catch(() => null);
  const tresc = poradnik({ maPlik: !!plik, dataAktualizacji: plik?.dataAktualizacji ?? null });
  // Slot „email-sekcja” (15g): na końcu wiadomości, oznaczony „Reklama”; brak kampanii = brak sekcji.
  const reklama = await reklamaDoEmaila();
  await wyslijEmail({
    ...tresc, tekst: reklama ? tresc.tekst + reklama : tresc.tekst, do: email,
    zalaczniki: [{ nazwa: "poradnik-czyste-powietrze.pdf", sciezka: plik?.sciezka ?? null, uwaga: plik ? (plik.zrodlo === "mdx" ? "wygenerowany z poradnika MDX (szkic do akceptacji)" : undefined) : "brak poradnika do wysłania – do uzupełnienia przez właściciela" }],
  });
  await db().odbiorcaPoradnika.update({ where: { id: o.id }, data: { wyslano: new Date() } });
  return { ok: true, email, komunikat: OK };
}
