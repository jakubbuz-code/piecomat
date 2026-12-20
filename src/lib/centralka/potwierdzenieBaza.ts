import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { smsMock, type DostawcaSms } from "@/lib/antyspam/sms";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { dataGodzina } from "@/lib/format";
import { trybDemo } from "@/lib/portfel/tryb";
import { wczytajPomostowe } from "./baza";
import { oplataPrzy } from "./pomostowe";
import { poprawnaOdpowiedz, poprawnyToken, skutekOdpowiedzi, stanPotwierdzenia, trescEmailaPotwierdzenia, trescSmsPotwierdzenia, wygasaPotwierdzenie, type RodzajPotwierdzenia } from "./potwierdzenie";

/** Potwierdzenie przez klienta wyniku kontaktu – operacje na bazie (wysyłka linku, odpowiedź, rozpatrzenie przez nadzór). */

type Wynik = { ok: true } | { ok: false; blad: string };
const skrot = (t: string) => createHash("sha256").update(t).digest("hex");

/**
 * Po zapisie wyniku kontaktu: SMS (bramka – atrapa) i e-mail z linkiem jednorazowym. Jedno potwierdzenie na wynik.
 * Błędy wysyłki nie cofają wyniku kontaktu (wołane po transakcji).
 */
export async function wyslijPotwierdzenie(wynikKontaktuId: string, o: { teraz?: Date; sms?: DostawcaSms } = {}): Promise<{ ok: boolean; token?: string }> {
  const teraz = o.teraz ?? new Date();
  const w = await db().wynikKontaktu.findUnique({ where: { id: wynikKontaktuId }, include: { zapytanie: { select: { id: true, numer: true, imie: true, email: true, telefon: true, zanonimizowano: true, demo: true } }, instalator: { select: { nazwa: true } }, potwierdzenie: { select: { id: true } } } });
  if (!w || w.potwierdzenie || w.zapytanie.zanonimizowano) return { ok: false };
  const rodzaj: RodzajPotwierdzenia = w.wynik === "SPOTKANIE_UMOWIONE" ? "spotkanie" : "stracony";
  const token = randomBytes(32).toString("base64url");
  const p = await db().potwierdzenieKlienta.create({
    data: { wynikKontaktuId: w.id, zapytanieId: w.zapytanieId, instalatorId: w.instalatorId, rodzaj, tokenSkrot: skrot(token), wyslano: teraz, wygasa: wygasaPotwierdzenie(teraz), demo: w.demo || w.zapytanie.demo || trybDemo() },
  });
  const link = `${adresStrony()}/potwierdz/${token}`;
  let smsOk = false, emailOk = false;
  if (/^\d{9}$/.test(w.zapytanie.telefon)) {
    try { await (o.sms ?? smsMock).wyslij(`+48${w.zapytanie.telefon}`, trescSmsPotwierdzenia(rodzaj, w.instalator.nazwa, link)); smsOk = true; } catch (e) { console.error("Potwierdzenie: SMS:", (e as Error).message); }
  }
  if (w.zapytanie.email) {
    const tresc = trescEmailaPotwierdzenia({ rodzaj, numer: w.zapytanie.numer, imie: w.zapytanie.imie, firma: w.instalator.nazwa, termin: w.terminSpotkania ? dataGodzina(w.terminSpotkania) : null, link });
    emailOk = (await wyslijEmail({ ...tresc, do: w.zapytanie.email, zapytanieId: w.zapytanie.id }).catch(() => ({ ok: false }))).ok;
  }
  await db().potwierdzenieKlienta.update({ where: { id: p.id }, data: { smsWyslano: smsOk, emailWyslano: emailOk } });
  await db().logAudytu.create({ data: { akcja: "pomostowe.potwierdzenie.wyslane", obiekt: "Zapytanie", obiektId: w.zapytanieId, zmiany: { kto: "system", rodzaj, sms: smsOk, email: emailOk } } });
  return { ok: true, token };
}

export async function potwierdzeniePoTokenie(token: string) {
  if (!poprawnyToken(token)) return null;
  return db().potwierdzenieKlienta.findUnique({
    where: { tokenSkrot: skrot(token) },
    include: { wynikKontaktu: { select: { terminSpotkania: true, instalator: { select: { nazwa: true } }, zapytanie: { select: { numer: true, zanonimizowano: true } } } } },
  });
}

/** Odpowiedź klienta. Jednorazowo (pierwsza odpowiedź wiąże), tylko przed wygaśnięciem linku. */
export async function odpowiedzNaPotwierdzenie(token: string, odp: string, teraz = new Date()): Promise<Wynik> {
  const p = await potwierdzeniePoTokenie(token);
  if (!p || p.wynikKontaktu.zapytanie.zanonimizowano) return { ok: false, blad: "Link jest nieaktualny albo niepoprawny." };
  const stan = stanPotwierdzenia(p, teraz);
  if (stan === "odpowiedziano") return { ok: false, blad: "Odpowiedź została już zapisana. Dziękujemy!" };
  if (stan === "wygaslo") return { ok: false, blad: "Link wygasł. Jeśli coś się nie zgadza, napisz do nas." };
  if (!poprawnaOdpowiedz(p.rodzaj, odp)) return { ok: false, blad: "Wybierz odpowiedź." };
  const pom = await wczytajPomostowe(db());
  const s = skutekOdpowiedzi(p.rodzaj, odp, oplataPrzy(pom, "spotkanie"));
  const n = await db().potwierdzenieKlienta.updateMany({
    where: { id: p.id, odpowiedziano: null, wygasa: { gt: teraz } },
    data: { odpowiedz: odp, odpowiedziano: teraz, spor: s.spor, podejrzenieObejscia: s.podejrzenieObejscia, oplataWstrzymana: s.wstrzymajOplate },
  });
  if (!n.count) return { ok: false, blad: "Odpowiedź została już zapisana. Dziękujemy!" };
  await db().logAudytu.create({ data: { akcja: s.doNadzoru ? "pomostowe.potwierdzenie.zgloszenie" : "pomostowe.potwierdzenie", obiekt: "Zapytanie", obiektId: p.zapytanieId, zmiany: { kto: "klient", rodzaj: p.rodzaj, odpowiedz: odp, ...s } } });
  return { ok: true };
}

/** Nadzór: zamknięcie zgłoszenia (sporu albo podejrzenia obejścia) z uzasadnieniem. */
export async function rozpatrzPotwierdzenie(o: { id: string; kto: string; uzasadnienie: string }): Promise<Wynik> {
  if (o.uzasadnienie.trim().length < 5) return { ok: false, blad: "Wpisz uzasadnienie (min. 5 znaków)." };
  const p = await db().potwierdzenieKlienta.findUnique({ where: { id: o.id } });
  const n = await db().potwierdzenieKlienta.updateMany({ where: { id: o.id, rozpatrzono: null, OR: [{ spor: true }, { podejrzenieObejscia: true }] }, data: { rozpatrzono: new Date(), rozpatrzyl: o.kto } });
  if (!p || !n.count) return { ok: false, blad: "Zgłoszenie nie istnieje albo zostało już rozpatrzone." };
  await db().logAudytu.create({ data: { akcja: "pomostowe.potwierdzenie.rozpatrzone", obiekt: "Zapytanie", obiektId: p.zapytanieId, zmiany: { kto: o.kto, uzasadnienie: o.uzasadnienie.trim().slice(0, 2000) } } });
  return { ok: true };
}
