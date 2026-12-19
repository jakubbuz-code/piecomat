import "server-only";
import type { StatusKontaInstalatora } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { linkAktywacyjny, linkZmianyHasla, zgloszenieInstalatoraOdrzucone, zgloszenieInstalatoraPrzyjete } from "@/lib/email/szablony";
import { type CelTokenu, formatTokenu, nowyTokenJednorazowy, poprawnyCel, skrotTokenu, stanTokenu, waznoscGodz } from "@/lib/auth/tokeny";
import { bladHasla, zahashujHaslo } from "@/lib/auth/haslo";
import { przygotujPlik, zapiszSprawdzony, type PlikSprawdzony } from "@/lib/pliki/serwer";
import { limitDlaIp } from "@/lib/ip";
import { uniewaznijStatusFirmy } from "@/lib/sesja";
import { usunZDysku } from "@/lib/pliki/katalog";
import { LIMIT_DOKUMENTU, TYPY_DOKUMENTOW } from "@/lib/pliki/sygnatury";
import type { DaneZgloszenia } from "./zgloszenie";
import { zmianaStatusuKonta } from "./statusy";
import { koniecDniaWarszawa } from "@/lib/czas";

export const LIMIT_ZGLOSZEN_Z_IP_NA_GODZ = 3;
/** Zgłoszenia bez rozpoznanego IP (brak X-Real-IP z nginx) dzielą jeden wspólny, twardy limit. */
export const LIMIT_ZGLOSZEN_BEZ_IP_NA_GODZ = 10;
const AKCJE_ZGLOSZEN = ["instalator.zgloszenie", "instalator.zgloszenie.powtorne"];
/** Ważne do końca podanego dnia w czasie polskim (Europe/Warsaw). */
const data = (v: string) => (v ? koniecDniaWarszawa(v) : null);

export type WynikZgloszenia = { ok: true } | { ok: false; blad: string; status?: number };

const czyKonfliktUnikalnosci = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

/**
 * Zgłoszenie firmy z formularza publicznego → Instalator (ZGLOSZONY, nieaktywny) + certyfikaty z plikami.
 * Kolejność chroni przed sprawdzaniem, kto jest zarejestrowany: limit → pełna walidacja (także sygnatur plików) →
 * dopiero potem sprawdzenie NIP/e-maila. Firma z istniejącym NIP-em lub e-mailem dostaje tę samą odpowiedź (i ten sam e-mail) co nowa.
 */
export async function zarejestrujInstalatora(d: DaneZgloszenia, pliki: { certyfikaty: (File | null)[]; oc: File | null }, ip: string | null): Promise<WynikZgloszenia> {
  const lim = limitDlaIp(ip, { naIp: LIMIT_ZGLOSZEN_Z_IP_NA_GODZ, globalnyBezIp: LIMIT_ZGLOSZEN_BEZ_IP_NA_GODZ });
  const ile = await db().logAudytu.count({ where: { akcja: { in: AKCJE_ZGLOSZEN }, kiedy: { gte: new Date(Date.now() - 3600_000) }, zmiany: { path: ["ipKlucz"], equals: lim.klucz } } });
  if (ile >= lim.limit) return { ok: false, blad: "Za dużo zgłoszeń z tego adresu. Spróbuj za godzinę.", status: 429 };

  // 1. Pełna walidacja plików, zanim cokolwiek zależy od zawartości bazy.
  if (!pliki.oc) return { ok: false, blad: "Dołącz polisę OC (PDF, JPG lub PNG)." };
  const sprawdz = (f: File) => przygotujPlik(f, { dozwolone: TYPY_DOKUMENTOW, maksBajtow: LIMIT_DOKUMENTU });
  const oc = await sprawdz(pliki.oc);
  if (!oc.ok) return { ok: false, blad: oc.blad };
  const certyfikaty: (PlikSprawdzony | null)[] = [];
  for (const i of d.certyfikaty.keys()) {
    const f = pliki.certyfikaty[i];
    if (!f) { certyfikaty.push(null); continue; }
    const w = await sprawdz(f);
    if (!w.ok) return { ok: false, blad: w.blad };
    certyfikaty.push(w.plik);
  }

  // 2. Dopiero teraz: czy firma już jest. Odpowiedź nieodróżnialna od nowego zgłoszenia.
  const powtorne = async (obiektId: string | null) => {
    await db().logAudytu.create({ data: { akcja: "instalator.zgloszenie.powtorne", obiekt: "Instalator", obiektId, zmiany: { nip: d.nip, ip, ipKlucz: lim.klucz } } });
    await wyslijEmail({ ...zgloszenieInstalatoraPrzyjete({ firma: d.firma }), do: d.email }).catch(() => undefined);
    return { ok: true } as const;
  };
  const istnieje = await db().instalator.findFirst({ where: { OR: [{ nip: d.nip }, { email: d.email }] }, select: { id: true } })
    ?? await db().uzytkownik.findUnique({ where: { email: d.email }, select: { id: true } });
  if (istnieje) return powtorne(istnieje.id);

  // 3. Zapis. Sprzątanie po błędzie wyłącznie po id utworzonym w tym żądaniu – nigdy po NIP (równoległe zgłoszenie tej samej firmy).
  let utworzonyId: string | null = null;
  try {
    const inst = await db().instalator.create({
      data: {
        nazwa: d.firma, nip: d.nip, adres: d.adres, kategorie: d.kategorie, osobaKontaktowa: d.osoba, telefon: d.telefon, email: d.email,
        statusKonta: "ZGLOSZONY", aktywny: false, obszarUwagi: d.powiaty || null, odbiorZgloszony: d.odbior, umowaZaakceptowano: new Date(), ipZgloszenia: ip,
        obszary: { create: d.wojewodztwa.map((w) => ({ wojewodztwoId: w })) },
      },
    });
    utworzonyId = inst.id;
    const dodaj = async (plik: PlikSprawdzony | null, rodzaj: "uprawnienie" | "oc", nazwa: string, wazneDo: string) => {
      const plikId = plik ? (await zapiszSprawdzony({ plik, rodzaj: rodzaj === "oc" ? "polisa_oc" : "certyfikat", instalatorId: inst.id })).id : null;
      await db().certyfikat.create({ data: { instalatorId: inst.id, rodzaj, nazwa, wazneDo: data(wazneDo), plikId } });
    };
    await dodaj(oc.plik, "oc", "Polisa OC", d.ocWazneDo);
    for (const [i, c] of d.certyfikaty.entries()) await dodaj(certyfikaty[i] ?? null, "uprawnienie", c.nazwa, c.wazneDo);
    await db().logAudytu.create({ data: { akcja: "instalator.zgloszenie", obiekt: "Instalator", obiektId: inst.id, zmiany: { nip: d.nip, umowa: "zaakceptowana (treść umowy do wgrania przez admina – wersja nieustalona)", ip, ipKlucz: lim.klucz } } });
  } catch (e) {
    if (utworzonyId) await usunZgloszenie(utworzonyId);
    // Równoległe zgłoszenie z tym samym NIP-em/e-mailem wygrało wyścig – odpowiadamy jak przy istniejącej firmie.
    if (!utworzonyId && czyKonfliktUnikalnosci(e)) return powtorne(null);
    throw e;
  }
  await wyslijEmail({ ...zgloszenieInstalatoraPrzyjete({ firma: d.firma }), do: d.email, instalatorId: utworzonyId }).catch(() => undefined);
  return { ok: true };
}

/** Usuwa porzucone zgłoszenie utworzone w bieżącym żądaniu (po id; tylko w statusie ZGLOSZONY). */
async function usunZgloszenie(id: string) {
  const pliki = await db().plik.findMany({ where: { instalatorId: id }, select: { klucz: true } });
  await db().$transaction([
    db().certyfikat.deleteMany({ where: { instalatorId: id } }),
    db().plik.deleteMany({ where: { instalatorId: id } }),
    db().obszarDzialania.deleteMany({ where: { instalatorId: id } }),
    db().instalator.deleteMany({ where: { id, statusKonta: "ZGLOSZONY" } }),
  ]);
  for (const p of pliki) await usunZDysku(p.klucz).catch(() => undefined);
}

const log = (akcja: string, id: string, zmiany: Record<string, unknown>) => db().logAudytu.create({ data: { akcja, obiekt: "Instalator", obiektId: id, zmiany: zmiany as object } });

export async function oznaczNipSprawdzony(id: string, kto: string, notatka: string) {
  const n = notatka.trim().slice(0, 1000);
  if (n.length < 3) return { ok: false as const, blad: "Opisz, gdzie sprawdzono NIP (np. biała lista VAT, status czynny)." };
  await db().instalator.update({ where: { id }, data: { nipSprawdzono: new Date(), nipSprawdzil: kto, notatkaWeryfikacji: n } });
  await log("instalator.nip.sprawdzony", id, { kto, notatka: n });
  return { ok: true as const };
}

/**
 * Wysyła (atrapa: zapisuje w skrzynce, z zamaskowanym tokenem) jednorazowy link do ustawienia hasła.
 * Cel „aktywacja” – pierwsze hasło; „haslo” – zmiana hasła konta, które już je ma (wymaga potwierdzenia nadzoru w akcji).
 * Poprzednie niewykorzystane linki użytkownika (obu celów) tracą ważność.
 */
export async function wyslijLinkAktywacyjny(uzytkownikId: string, firma: string, kto: string, cel: CelTokenu = "aktywacja") {
  const u = await db().uzytkownik.findUniqueOrThrow({ where: { id: uzytkownikId } });
  const godz = waznoscGodz(cel);
  const t = nowyTokenJednorazowy(new Date(), godz);
  await db().$transaction([
    db().tokenJednorazowy.updateMany({ where: { uzytkownikId, uzyto: null }, data: { uzyto: new Date() } }),
    db().tokenJednorazowy.create({ data: { uzytkownikId, cel, skrot: t.skrot, wygasa: t.wygasa } }),
  ]);
  const link = `${adresStrony()}/konto/aktywuj/${t.jawny}`;
  const tresc = cel === "haslo" ? linkZmianyHasla({ firma, link, waznyGodz: godz }) : linkAktywacyjny({ firma, link, waznyGodz: godz });
  await wyslijEmail({ ...tresc, do: u.email, instalatorId: u.instalatorId });
  await log(cel === "haslo" ? "instalator.link.haslo" : "instalator.link.aktywacyjny", u.instalatorId ?? uzytkownikId, { kto, do: u.email });
}

class BladDecyzji extends Error {}

export async function zmienStatusKonta(id: string, nowy: StatusKontaInstalatora, kto: string, powod: string | null) {
  const inst = await db().instalator.findUnique({ where: { id }, include: { uzytkownicy: true } });
  if (!inst) return { ok: false as const, blad: "Nie znaleziono firmy." };
  const w = zmianaStatusuKonta(inst.statusKonta, nowy, { nipSprawdzony: !!inst.nipSprawdzono, powod });
  if (!w.ok) return w;
  if (nowy === "AKTYWNY" && !inst.email) return { ok: false as const, blad: "Firma nie ma adresu e-mail – nie można wysłać linku aktywacyjnego." };
  const pierwszaAktywacja = nowy === "AKTYWNY" && inst.uzytkownicy.length === 0;

  // Sprawdzenie e-maila, utworzenie konta i zmiana statusu – jedna transakcja: przy kolizji nic się nie zmienia, decyzję można ponowić.
  let nowyUzytkownikId: string | null = null;
  try {
    await db().$transaction(async (tx) => {
      const zmiana = await tx.instalator.updateMany({
        where: { id, statusKonta: inst.statusKonta },
        data: { statusKonta: nowy, aktywny: nowy === "AKTYWNY", powodOdrzucenia: nowy === "ODRZUCONY" || nowy === "ZAWIESZONY" ? powod!.trim() : null },
      });
      if (zmiana.count !== 1) throw new BladDecyzji("Status firmy zmienił się w międzyczasie. Odśwież stronę i spróbuj ponownie.");
      if (pierwszaAktywacja) {
        // Pierwsza aktywacja: konto bez hasła; hasło ustawia osoba z firmy przez jednorazowy link.
        if (await tx.uzytkownik.findUnique({ where: { email: inst.email! }, select: { id: true } })) {
          throw new BladDecyzji("Adres e-mail firmy jest już używany przez inne konto. Zmień adres i spróbuj ponownie.");
        }
        nowyUzytkownikId = (await tx.uzytkownik.create({ data: { email: inst.email!, imie: inst.osobaKontaktowa, rola: "INSTALATOR", instalatorId: id } })).id;
      }
      await tx.logAudytu.create({ data: { akcja: "instalator.status", obiekt: "Instalator", obiektId: id, zmiany: { kto, przed: inst.statusKonta, po: nowy, powod } } });
    });
  } catch (e) {
    if (e instanceof BladDecyzji) return { ok: false as const, blad: e.message };
    if (czyKonfliktUnikalnosci(e)) return { ok: false as const, blad: "Adres e-mail firmy jest już używany przez inne konto. Zmień adres i spróbuj ponownie." };
    throw e;
  } finally {
    uniewaznijStatusFirmy(id); // sesje firmy sprawdzą nowy status od razu
  }

  if (nowyUzytkownikId) {
    try {
      await wyslijLinkAktywacyjny(nowyUzytkownikId, inst.nazwa, kto);
    } catch {
      return { ok: false as const, blad: "Konto jest aktywne, ale nie udało się wysłać linku. Użyj „Wyślij nowy link do ustawienia hasła”." };
    }
  }
  if (nowy === "ODRZUCONY" && inst.email) {
    await wyslijEmail({ ...zgloszenieInstalatoraOdrzucone({ firma: inst.nazwa, powod: powod!.trim() }), do: inst.email, instalatorId: id }).catch(() => undefined);
  }
  return { ok: true as const };
}

/** Ustawienie hasła z jednorazowego linku (aktywacja albo zmiana hasła). Token zużywany atomowo razem z zapisem hasła. */
export async function aktywujKonto(jawny: string, haslo: string, powtorzone: string, teraz = new Date()) {
  if (!formatTokenu(jawny)) return { ok: false as const, blad: "Link jest nieprawidłowy." };
  const t = await db().tokenJednorazowy.findUnique({ where: { skrot: skrotTokenu(jawny) }, include: { uzytkownik: { include: { instalator: true } } } });
  const stan = stanTokenu(t, teraz);
  if (stan !== "ok" || !t || !poprawnyCel(t.cel)) return { ok: false as const, blad: stan === "wygasl" ? "Link wygasł. Poproś nadzór o nowy." : "Link był już użyty albo jest nieprawidłowy." };
  if (t.uzytkownik.instalator && t.uzytkownik.instalator.statusKonta !== "AKTYWNY") return { ok: false as const, blad: "Konto firmy nie jest aktywne." };
  if (haslo !== powtorzone) return { ok: false as const, blad: "Hasła się różnią." };
  const b = bladHasla(haslo, t.uzytkownik.email);
  if (b) return { ok: false as const, blad: b };
  const hasloHash = await zahashujHaslo(haslo);
  const ok = await db().$transaction(async (tx) => {
    // Warunek powtarza wszystkie kontrole (nieużyty, ważny, ten sam cel) – dwa równoległe żądania: wygrywa jedno.
    const zuzyty = await tx.tokenJednorazowy.updateMany({ where: { id: t.id, uzyto: null, cel: t.cel, wygasa: { gt: teraz } }, data: { uzyto: teraz } });
    if (zuzyty.count !== 1) return false;
    await tx.uzytkownik.update({ where: { id: t.uzytkownikId }, data: { hasloHash } });
    await tx.logAudytu.create({ data: { akcja: t.cel === "haslo" ? "konto.haslo.zmiana" : "konto.aktywacja", obiekt: "Uzytkownik", obiektId: t.uzytkownik.email, uzytkownikId: t.uzytkownikId } });
    return true;
  });
  if (!ok) return { ok: false as const, blad: "Link był już użyty albo wygasł." };
  return { ok: true as const };
}
