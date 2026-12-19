"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { adresKlienta, limitDlaIp } from "@/lib/ip";
import { wersjeDoLogu } from "@/lib/zgody/serwer";
import { linkiKarty, odpowiedziKarty } from "@/lib/kartaDomu/serwer";
import { emailKartyDomu } from "@/lib/kartaDomu/email";
import { wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { tekstZakresu, wynikPrzewodnika, zakresMocy } from "@/components/strona/przewodnikLogika";

export interface StanKartyDomu { ok?: boolean; blad?: string; komunikat?: string; email?: string }

const schemat = z.object({ email: z.email("Podaj poprawny adres e-mail, np. jan@poczta.pl.").max(120, "Adres e-mail jest za długi.") });
const LIMIT_Z_IP_NA_GODZ = 5;
const LIMIT_BEZ_IP_NA_GODZ = 20;
const OK = "Gotowe. Karta domu jest w drodze na Twój e-mail. W wiadomości jest też link, który przywróci Twoje odpowiedzi.";

/**
 * Karta domu PDF na e-mail (drabina zobowiązań, szczebel 2): tylko e-mail, bez telefonu, nie trafia do instalatora.
 * Zgoda marketingowa opcjonalna, domyślnie niezaznaczona, log z wersją treści.
 */
export async function wyslijKarteDomu(_: StanKartyDomu | undefined, f: FormData): Promise<StanKartyDomu> {
  if (typeof f.get("strona") === "string" && f.get("strona") !== "") return { ok: true, komunikat: OK };
  const email = typeof f.get("email") === "string" ? (f.get("email") as string).trim().toLowerCase() : "";
  const w = schemat.safeParse({ email });
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Niepoprawny adres e-mail.", email };
  const parametry = typeof f.get("parametry") === "string" ? (f.get("parametry") as string).slice(0, 600) : "";
  const o = odpowiedziKarty(Object.fromEntries(new URLSearchParams(parametry)));
  if (!o) return { blad: "Brakuje odpowiedzi o domu. Wróć do przewodnika i odpowiedz na pytania.", email };
  if (!bazaDostepna()) return { ok: true, email, komunikat: "Wersja pokazowa: karta nie została wysłana, a adres nie został zapisany." };

  const ip = adresKlienta(await headers());
  const lim = limitDlaIp(ip, { naIp: LIMIT_Z_IP_NA_GODZ, globalnyBezIp: LIMIT_BEZ_IP_NA_GODZ });
  if ((await db().odbiorcaKartyDomu.count({ where: { ip: ip ?? null, utworzono: { gte: new Date(Date.now() - 3600_000) } } })) >= lim.limit) {
    return { blad: "Za dużo zgłoszeń z tego adresu. Spróbuj za godzinę.", email };
  }
  const marketing = f.get("zgodaMarketing") === "tak";
  const l = linkiKarty(o, adresStrony());
  const rekord = await db().odbiorcaKartyDomu.create({
    data: { email, parametry: l.parametry, ip, zgodaMarketing: marketing, wersjaZgodyMarketing: (await wersjeDoLogu(["marketing_email"], f)).marketing_email },
  });
  const wsp = await wspolczynnikiDoboru();
  const zakres = zakresMocy(wsp, o, wynikPrzewodnika(wsp, o));
  await wyslijEmail({
    ...emailKartyDomu({ linkPdf: l.pdf, linkPowrotny: l.powrot, linkOgledzin: l.ogledziny, zakres: zakres ? tekstZakresu(zakres) : null, marketing }),
    do: email,
    zalaczniki: [{ nazwa: "karta-domu.pdf", sciezka: null, uwaga: "generowana na żądanie z linku w treści (/api/karta-domu)" }],
  });
  await db().odbiorcaKartyDomu.update({ where: { id: rekord.id }, data: { wyslano: new Date() } });
  return { ok: true, email, komunikat: OK };
}
