import "server-only";
import type { StatusKontaInstalatora } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { linkAktywacyjny, zgloszenieInstalatoraOdrzucone, zgloszenieInstalatoraPrzyjete } from "@/lib/email/szablony";
import { WAZNOSC_AKTYWACJI_GODZ, formatTokenu, nowyTokenJednorazowy, skrotTokenu, stanTokenu } from "@/lib/auth/tokeny";
import { bladHasla, zahashujHaslo } from "@/lib/auth/haslo";
import { zapiszPlik } from "@/lib/pliki/serwer";
import { usunZDysku } from "@/lib/pliki/katalog";
import { LIMIT_DOKUMENTU, TYPY_DOKUMENTOW } from "@/lib/pliki/sygnatury";
import type { DaneZgloszenia } from "./zgloszenie";
import { zmianaStatusuKonta } from "./statusy";

export const LIMIT_ZGLOSZEN_Z_IP_NA_GODZ = 3;
const data = (v: string) => (v ? new Date(`${v}T23:59:59Z`) : null);

export type WynikZgloszenia = { ok: true } | { ok: false; blad: string; status?: number };

/**
 * Zgłoszenie firmy z formularza publicznego → Instalator (ZGLOSZONY, nieaktywny) + certyfikaty z plikami.
 * Firma z istniejącym NIP-em lub e-mailem dostaje tę samą odpowiedź co nowa (bez ujawniania, kto jest zarejestrowany).
 */
export async function zarejestrujInstalatora(d: DaneZgloszenia, pliki: { certyfikaty: (File | null)[]; oc: File | null }, ip: string | null): Promise<WynikZgloszenia> {
  if (ip) {
    const ile = await db().instalator.count({ where: { ipZgloszenia: ip, zgloszono: { gte: new Date(Date.now() - 3600_000) } } });
    if (ile >= LIMIT_ZGLOSZEN_Z_IP_NA_GODZ) return { ok: false, blad: "Za dużo zgłoszeń z tego adresu. Spróbuj za godzinę.", status: 429 };
  }
  if (!pliki.oc) return { ok: false, blad: "Dołącz polisę OC (PDF, JPG lub PNG)." };
  const istnieje = await db().instalator.findFirst({ where: { OR: [{ nip: d.nip }, { email: d.email }] }, select: { id: true } })
    ?? await db().uzytkownik.findUnique({ where: { email: d.email }, select: { id: true } });
  if (istnieje) {
    await db().logAudytu.create({ data: { akcja: "instalator.zgloszenie.powtorne", obiekt: "Instalator", obiektId: istnieje.id, zmiany: { nip: d.nip } } });
    return { ok: true };
  }

  try {
    const inst = await db().instalator.create({
      data: {
        nazwa: d.firma, nip: d.nip, adres: d.adres, kategorie: d.kategorie, osobaKontaktowa: d.osoba, telefon: d.telefon, email: d.email,
        statusKonta: "ZGLOSZONY", aktywny: false, obszarUwagi: d.powiaty || null, odbiorZgloszony: d.odbior, umowaZaakceptowano: new Date(), ipZgloszenia: ip,
        obszary: { create: d.wojewodztwa.map((w) => ({ wojewodztwoId: w })) },
      },
    });
    const dodaj = async (plik: File | null, rodzaj: "uprawnienie" | "oc", nazwa: string, wazneDo: string) => {
      let plikId: string | null = null;
      if (plik) {
        const w = await zapiszPlik({ plik, rodzaj: rodzaj === "oc" ? "polisa_oc" : "certyfikat", dozwolone: TYPY_DOKUMENTOW, maksBajtow: LIMIT_DOKUMENTU, instalatorId: inst.id });
        if (!w.ok) throw new BladPliku(w.blad);
        plikId = w.id;
      }
      await db().certyfikat.create({ data: { instalatorId: inst.id, rodzaj, nazwa, wazneDo: data(wazneDo), plikId } });
    };
    await dodaj(pliki.oc, "oc", "Polisa OC", d.ocWazneDo);
    for (const [i, c] of d.certyfikaty.entries()) await dodaj(pliki.certyfikaty[i] ?? null, "uprawnienie", c.nazwa, c.wazneDo);
    await db().logAudytu.create({ data: { akcja: "instalator.zgloszenie", obiekt: "Instalator", obiektId: inst.id, zmiany: { nip: d.nip, umowa: "zaakceptowana (treść umowy do wgrania przez admina – wersja nieustalona)", ip } } });
    await wyslijEmail({ ...zgloszenieInstalatoraPrzyjete({ firma: d.firma }), do: d.email, instalatorId: inst.id }).catch(() => undefined);
    return { ok: true };
  } catch (e) {
    // Sprzątanie po nieudanym zgłoszeniu (np. zły typ pliku certyfikatu): bez porzuconych plików i firm.
    await usunZgloszenie(d.nip);
    if (e instanceof BladPliku) return { ok: false, blad: e.message };
    throw e;
  }
}

class BladPliku extends Error {}

async function usunZgloszenie(nip: string) {
  const inst = await db().instalator.findUnique({ where: { nip } });
  if (!inst || inst.statusKonta !== "ZGLOSZONY") return;
  const pliki = await db().plik.findMany({ where: { instalatorId: inst.id } });
  await db().$transaction([
    db().certyfikat.deleteMany({ where: { instalatorId: inst.id } }),
    db().plik.deleteMany({ where: { instalatorId: inst.id } }),
    db().obszarDzialania.deleteMany({ where: { instalatorId: inst.id } }),
    db().instalator.delete({ where: { id: inst.id } }),
  ]);
  for (const p of pliki) await usunZDysku(p.klucz);
}

const log = (akcja: string, id: string, zmiany: Record<string, unknown>) => db().logAudytu.create({ data: { akcja, obiekt: "Instalator", obiektId: id, zmiany: zmiany as object } });

export async function oznaczNipSprawdzony(id: string, kto: string, notatka: string) {
  const n = notatka.trim().slice(0, 1000);
  if (n.length < 3) return { ok: false as const, blad: "Opisz, gdzie sprawdzono NIP (np. biała lista VAT, status czynny)." };
  await db().instalator.update({ where: { id }, data: { nipSprawdzono: new Date(), nipSprawdzil: kto, notatkaWeryfikacji: n } });
  await log("instalator.nip.sprawdzony", id, { kto, notatka: n });
  return { ok: true as const };
}

/** Wysyła (atrapa: zapisuje w skrzynce) jednorazowy link do ustawienia hasła; poprzednie niewykorzystane linki tracą ważność. */
export async function wyslijLinkAktywacyjny(uzytkownikId: string, firma: string, kto: string) {
  const u = await db().uzytkownik.findUniqueOrThrow({ where: { id: uzytkownikId } });
  const t = nowyTokenJednorazowy();
  await db().$transaction([
    db().tokenJednorazowy.updateMany({ where: { uzytkownikId, cel: "aktywacja", uzyto: null }, data: { uzyto: new Date() } }),
    db().tokenJednorazowy.create({ data: { uzytkownikId, cel: "aktywacja", skrot: t.skrot, wygasa: t.wygasa } }),
  ]);
  await wyslijEmail({ ...linkAktywacyjny({ firma, link: `${adresStrony()}/konto/aktywuj/${t.jawny}`, waznyGodz: WAZNOSC_AKTYWACJI_GODZ }), do: u.email, instalatorId: u.instalatorId });
  await log("instalator.link.aktywacyjny", u.instalatorId ?? uzytkownikId, { kto, do: u.email });
}

export async function zmienStatusKonta(id: string, nowy: StatusKontaInstalatora, kto: string, powod: string | null) {
  const inst = await db().instalator.findUnique({ where: { id }, include: { uzytkownicy: true } });
  if (!inst) return { ok: false as const, blad: "Nie znaleziono firmy." };
  const w = zmianaStatusuKonta(inst.statusKonta, nowy, { nipSprawdzony: !!inst.nipSprawdzono, powod });
  if (!w.ok) return w;
  if (nowy === "AKTYWNY" && !inst.email) return { ok: false as const, blad: "Firma nie ma adresu e-mail – nie można wysłać linku aktywacyjnego." };

  await db().instalator.update({
    where: { id },
    data: { statusKonta: nowy, aktywny: nowy === "AKTYWNY", powodOdrzucenia: nowy === "ODRZUCONY" || nowy === "ZAWIESZONY" ? powod!.trim() : null },
  });
  await log("instalator.status", id, { kto, przed: inst.statusKonta, po: nowy, powod });

  if (nowy === "AKTYWNY" && inst.uzytkownicy.length === 0) {
    // Pierwsza aktywacja: konto bez hasła; hasło ustawia osoba z firmy przez jednorazowy link.
    const zajety = await db().uzytkownik.findUnique({ where: { email: inst.email! } });
    if (zajety) return { ok: false as const, blad: "Adres e-mail firmy jest już używany przez inne konto. Zmień adres i spróbuj ponownie." };
    const u = await db().uzytkownik.create({ data: { email: inst.email!, imie: inst.osobaKontaktowa, rola: "INSTALATOR", instalatorId: id } });
    await wyslijLinkAktywacyjny(u.id, inst.nazwa, kto);
  }
  if (nowy === "ODRZUCONY" && inst.email) {
    await wyslijEmail({ ...zgloszenieInstalatoraOdrzucone({ firma: inst.nazwa, powod: powod!.trim() }), do: inst.email, instalatorId: id }).catch(() => undefined);
  }
  return { ok: true as const };
}

/** Ustawienie hasła z jednorazowego linku. Token zużywany atomowo (dwa równoległe żądania – wygrywa jedno). */
export async function aktywujKonto(jawny: string, haslo: string, powtorzone: string) {
  if (!formatTokenu(jawny)) return { ok: false as const, blad: "Link jest nieprawidłowy." };
  const t = await db().tokenJednorazowy.findUnique({ where: { skrot: skrotTokenu(jawny) }, include: { uzytkownik: { include: { instalator: true } } } });
  const stan = stanTokenu(t);
  if (stan !== "ok" || !t) return { ok: false as const, blad: stan === "wygasl" ? "Link wygasł. Poproś nadzór o nowy." : "Link był już użyty albo jest nieprawidłowy." };
  if (t.uzytkownik.instalator && t.uzytkownik.instalator.statusKonta !== "AKTYWNY") return { ok: false as const, blad: "Konto firmy nie jest aktywne." };
  if (haslo !== powtorzone) return { ok: false as const, blad: "Hasła się różnią." };
  const b = bladHasla(haslo, t.uzytkownik.email);
  if (b) return { ok: false as const, blad: b };
  const hasloHash = await zahashujHaslo(haslo);
  const zuzyty = await db().tokenJednorazowy.updateMany({ where: { id: t.id, uzyto: null }, data: { uzyto: new Date() } });
  if (zuzyty.count !== 1) return { ok: false as const, blad: "Link był już użyty." };
  await db().uzytkownik.update({ where: { id: t.uzytkownikId }, data: { hasloHash } });
  await db().logAudytu.create({ data: { akcja: "konto.aktywacja", obiekt: "Uzytkownik", obiektId: t.uzytkownik.email, uzytkownikId: t.uzytkownikId } });
  return { ok: true as const };
}
