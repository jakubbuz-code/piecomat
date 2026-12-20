import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { StatusZapytania } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { przekazDalej, zakonczPrzydzial } from "@/lib/czasReakcji/serwer";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { dostarczKontakt, normalizujTelefon, type Zaleznosci } from "@/lib/leady/przyjmij";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import { BladPortfela, OPCJE_TX, pobierzOplate } from "@/lib/portfel/ksiega";
import { wczytajPortfel } from "@/lib/portfel/serwer";
import { CENA_DO_USTALENIA, cenaDoUstalenia, cenaZapytania } from "@/lib/portfel/ustawienia";
import { trybDemo } from "@/lib/portfel/tryb";
import { stanUmowy } from "@/lib/zgody/umowa";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { pytanieOWizyte, spotkanieInstalatora, spotkanieKlienta, sprzecznoscInstalatora, type DaneSpotkania } from "@/lib/email/szablony";
import { dataGodzina } from "@/lib/format";
import { wczytajCentralke, wczytajPomostowe } from "./baza";
import { operatorPolaczen, type OperatorPolaczen } from "./operator";
import { decyzjaRoutingu, KLUCZ_POMOSTOWYCH, mozeStracony, oplataPrzy, POWODY_STRACONEGO, skutekSprzecznosci, sprawdzPomostowe, sprawdzTerminSpotkania, type UstawieniaPomostowe } from "./pomostowe";
import { nagrywajPolaczenie } from "./ustawienia";
import { KONCOWE } from "./zdarzenia";
import { usunNagraniaUOperatora } from "./nagrania";
import { wskaznikiWiarygodnosci, type Wskazniki } from "./wskazniki";
import { wyslijPotwierdzenie } from "./potwierdzenieBaza";

/**
 * Połączenia pomostowe – operacje na bazie: wynik kontaktu (spotkanie umówione / kontakt stracony), połączenia
 * przychodzące na numer Piecomatu, sprzeczności i blokada przydziałów, pytanie „Czy instalator był?”, nagrania (retencja).
 */

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };

const log = (tx: Prisma.TransactionClient, akcja: string, obiektId: string, zmiany: Record<string, unknown>, obiekt = "Zapytanie") =>
  tx.logAudytu.create({ data: { akcja, obiekt, obiektId, zmiany: zmiany as Prisma.InputJsonValue } });

const zablokuj = (tx: Prisma.TransactionClient, zapytanieId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`centralka:${zapytanieId}`}))`;

/** Statusy, w których instalator może oznaczyć wynik kontaktu (przed spotkaniem). */
const PRZED_SPOTKANIEM: StatusZapytania[] = ["PRZYDZIELONE", "PRZYJETE", "KONTAKT"];
const WYLACZONE = "Połączenia pomostowe są wyłączone przez nadzór.";

async function mojeZapytanie(instalatorId: string, numer: string) {
  const z = await db().zapytanie.findUnique({ where: { numer } });
  return z && z.instalatorId === instalatorId ? z : null;
}

/** Próby połączeń firmy przy zapytaniu w ramach przydziału (gdy znany), inaczej wszystkie połączenia tej firmy. */
async function probyFirmy(tx: Prisma.TransactionClient, zapytanieId: string, instalatorId: string, przydzialId: string | null) {
  const l = await tx.polaczenieTelefoniczne.findMany({ where: { zapytanieId, instalatorId, ...(przydzialId ? { OR: [{ przydzialId }, { kierunek: "przychodzace" }] } : {}) }, orderBy: { rozpoczeto: "asc" } });
  return l.map((p) => ({ rozpoczeto: p.rozpoczeto, odebrane: p.odebrane, kierunek: p.kierunek, zakonczona: KONCOWE.includes(p.status) }));
}

export async function zapiszPomostowe(wartosc: unknown, kto: string): Promise<Wynik> {
  const w = sprawdzPomostowe(wartosc);
  if (!w.ok) return w;
  await db().$transaction(async (tx) => {
    const przed = await tx.konfiguracja.findUnique({ where: { klucz: KLUCZ_POMOSTOWYCH } });
    const v = w.wartosc as unknown as Prisma.InputJsonValue;
    await tx.konfiguracja.upsert({ where: { klucz: KLUCZ_POMOSTOWYCH }, update: { wartosc: v, zatwierdzil: kto }, create: { klucz: KLUCZ_POMOSTOWYCH, wartosc: v, zatwierdzil: kto } });
    await log(tx, "konfiguracja.pomostowe", KLUCZ_POMOSTOWYCH, { kto, przed: przed?.wartosc ?? null, po: v }, "Konfiguracja");
  });
  return { ok: true };
}

// ───────── Spotkanie umówione ─────────

/**
 * „Spotkanie umówione”: wymaga co najmniej jednej odebranej rozmowy firmy z klientem przez centralkę. W jednej transakcji
 * (blokada na zapytanie): status „Oględziny”, zamknięcie przydziału, zapis wyniku i – zależnie od trybu rozliczenia –
 * opłata z portfela. Po zapisie: e-maile do klienta i firmy z danymi, pełny lead do integracji firmy (dostarczKontakt).
 */
export async function oznaczSpotkanie(o: { instalatorId: string; numer: string; termin: Date; kto: string; teraz?: Date; zal?: Zaleznosci }): Promise<Wynik> {
  const teraz = o.teraz ?? new Date();
  const pom = await wczytajPomostowe(db());
  if (!pom.wlaczony) return { ok: false, blad: WYLACZONE };
  const z = await mojeZapytanie(o.instalatorId, o.numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (z.zanonimizowano) return { ok: false, blad: "Dane klienta zostały usunięte (RODO)." };
  if (!PRZED_SPOTKANIEM.includes(z.status)) return { ok: false, blad: "Spotkanie można oznaczyć tylko przed oględzinami (zapytanie w obsłudze)." };
  if (z.status === "PRZYDZIELONE" && pom.trybRozliczeniaLeada === "za_przyjecie") return { ok: false, blad: "Najpierw przyjmij zapytanie." };
  const bt = sprawdzTerminSpotkania(o.termin, teraz);
  if (bt) return { ok: false, blad: bt };
  const oplata = oplataPrzy(pom, "spotkanie");
  if (oplata) {
    const [u, inst] = await Promise.all([wczytajPortfel(), db().instalator.findUnique({ where: { id: o.instalatorId }, select: { cenaZapytaniaGrosze: true } })]);
    if (cenaDoUstalenia(u, inst?.cenaZapytaniaGrosze)) return { ok: false, blad: CENA_DO_USTALENIA };
    if (cenaZapytania(u, inst?.cenaZapytaniaGrosze) != null && !(await stanUmowy(o.instalatorId)).zaakceptowana) {
      return { ok: false, blad: "Aby oznaczać płatne spotkania, zaakceptuj aktualną umowę z Piecomatem (menu „Umowa z Piecomatem”)." };
    }
  }
  let wynikId = "";
  try {
    await db().$transaction(async (tx) => {
      await zablokuj(tx, z.id);
      const q = await tx.zapytanie.findUniqueOrThrow({ where: { id: z.id }, select: { status: true, instalatorId: true, przyjeto: true, numer: true } });
      if (q.instalatorId !== o.instalatorId || !PRZED_SPOTKANIEM.includes(q.status)) throw new BladPortfela("KONFLIKT_KLUCZA", "Zapytanie zmieniło się w międzyczasie – odśwież stronę.");
      const przydzial = await tx.przydzialZapytania.findFirst({ where: { zapytanieId: z.id, instalatorId: o.instalatorId, wynik: "AKTYWNY" } });
      const proby = await probyFirmy(tx, z.id, o.instalatorId, przydzial?.id ?? null);
      if (!proby.some((p) => p.odebrane)) throw new BladPortfela("NIEDOSTEPNE", "„Spotkanie umówione” wymaga odebranej rozmowy z klientem przez centralkę Piecomatu.");
      await tx.zapytanie.update({ where: { id: z.id }, data: { status: "OGLEDZINY", przyjeto: q.przyjeto ?? teraz } });
      if (przydzial) await zakonczPrzydzial(tx, z.id, "SPOTKANIE", teraz);
      wynikId = (await tx.wynikKontaktu.create({ data: { zapytanieId: z.id, instalatorId: o.instalatorId, przydzialId: przydzial?.id ?? null, wynik: "SPOTKANIE_UMOWIONE", terminSpotkania: o.termin, kto: o.kto, demo: z.demo || trybDemo() } })).id;
      if (oplata) {
        const u = await wczytajPortfel(tx);
        const inst = await tx.instalator.findUnique({ where: { id: o.instalatorId }, select: { cenaZapytaniaGrosze: true } });
        const op = await pobierzOplate(tx, { zapytanieId: z.id, numer: q.numer, instalatorId: o.instalatorId, cenaGrosze: cenaZapytania(u, inst?.cenaZapytaniaGrosze), blokadaUjemnegoSalda: u.blokadaUjemnegoSalda, kto: o.kto, demo: trybDemo() });
        if (op?.nowy) await log(tx, "portfel.oplata", z.id, { kto: o.kto, instalatorId: o.instalatorId, kwotaGrosze: op.wpis.kwotaGrosze, tryb: pom.trybRozliczeniaLeada, saldoPoGrosze: String(op.wpis.saldoPoGrosze) });
      }
      await log(tx, "pomostowe.spotkanie", z.id, { kto: o.kto, instalatorId: o.instalatorId, termin: o.termin.toISOString() });
      await log(tx, "zapytanie.status", z.id, { kto: o.kto, przed: q.status, po: "OGLEDZINY", powod: "spotkanie umówione" });
    }, OPCJE_TX);
  } catch (e) {
    if (e instanceof BladPortfela) return { ok: false, blad: e.kod === "BRAK_SRODKOW" ? "Brak wystarczających środków w portfelu. Doładuj portfel, aby oznaczyć spotkanie." : e.message };
    throw e;
  }
  // Po zatwierdzeniu: statystyka ścieżki, e-maile i pełny lead do integracji. Błędy nie cofają oznaczenia.
  await zapiszZdarzenie("PRZYJETE", { kategoria: z.kategoria, wojewodztwo: z.wojewodztwo, przebieg: z.przebiegLejka });
  await emaileSpotkania(z.id, o.termin).catch((e) => console.error("Pomostowe: e-maile spotkania:", (e as Error).message));
  // Potwierdzenie terminu przez klienta (SMS + e-mail z linkiem jednorazowym).
  await wyslijPotwierdzenie(wynikId, { teraz }).catch((e) => console.error("Pomostowe: potwierdzenie klienta:", (e as Error).message));
  try {
    const zapisane = await magazynPrisma().pobierzZapytanie(z.id);
    if (zapisane) await dostarczKontakt(zapisane, o.zal ?? zaleznosciProdukcyjne());
  } catch (e) {
    console.error("Pomostowe: dostarczenie kontaktu:", (e as Error).message);
  }
  return { ok: true };
}

async function emaileSpotkania(zapytanieId: string, termin: Date) {
  const z = await db().zapytanie.findUniqueOrThrow({ where: { id: zapytanieId }, include: { instalator: { select: { id: true, nazwa: true, telefon: true, email: true } } } });
  if (!z.instalator) return;
  const d: DaneSpotkania = {
    numer: z.numer, termin: dataGodzina(termin), imie: z.imie, telefon: `+48 ${z.telefon.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}`, email: z.email,
    kodPocztowy: z.kodPocztowy, gmina: z.gminaId, powiat: z.powiat, wojewodztwo: z.wojewodztwo,
    firma: z.instalator.nazwa, telefonFirmy: z.instalator.telefon, emailFirmy: z.instalator.email,
  };
  if (z.email) await wyslijEmail({ ...spotkanieKlienta(d), do: z.email, zapytanieId: z.id });
  if (z.instalator.email) await wyslijEmail({ ...spotkanieInstalatora(d), do: z.instalator.email, zapytanieId: z.id, instalatorId: z.instalator.id });
}

// ───────── Kontakt stracony ─────────

/**
 * „Kontakt stracony”: bez odebranej rozmowy – dopiero po min. liczbie prób w różnych porach; po odebranej rozmowie –
 * z powodem z listy. Zapis wyniku (jeden na przydział) i przekazanie zapytania kolejnej firmie albo do kolejki konsultanta.
 */
export async function oznaczStracony(o: { instalatorId: string; numer: string; powod: string; opis: string; kto: string; teraz?: Date; zal?: Zaleznosci }): Promise<Wynik<{ nowy: string | null }>> {
  const teraz = o.teraz ?? new Date();
  const pom = await wczytajPomostowe(db());
  if (!pom.wlaczony) return { ok: false, blad: WYLACZONE };
  const z = await mojeZapytanie(o.instalatorId, o.numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (!PRZED_SPOTKANIEM.includes(z.status)) return { ok: false, blad: "„Kontakt stracony” można oznaczyć tylko przed umówieniem spotkania." };
  const opis = o.opis.trim();
  let wynikId = "";
  try {
    await db().$transaction(async (tx) => {
      await zablokuj(tx, z.id);
      const q = await tx.zapytanie.findUniqueOrThrow({ where: { id: z.id }, select: { status: true, instalatorId: true } });
      if (q.instalatorId !== o.instalatorId || !PRZED_SPOTKANIEM.includes(q.status)) throw new BladPortfela("KONFLIKT_KLUCZA", "Zapytanie zmieniło się w międzyczasie – odśwież stronę.");
      const przydzial = await tx.przydzialZapytania.findFirst({ where: { zapytanieId: z.id, instalatorId: o.instalatorId, wynik: "AKTYWNY" } });
      const m = mozeStracony(await probyFirmy(tx, z.id, o.instalatorId, przydzial?.id ?? null), o.powod, opis, pom);
      if (!m.ok) throw new BladPortfela("NIEDOSTEPNE", m.blad);
      wynikId = (await tx.wynikKontaktu.create({ data: { zapytanieId: z.id, instalatorId: o.instalatorId, przydzialId: przydzial?.id ?? null, wynik: "KONTAKT_STRACONY", powod: o.powod, opis: opis || null, kto: o.kto, demo: z.demo || trybDemo() } })).id;
      await log(tx, "pomostowe.stracony", z.id, { kto: o.kto, instalatorId: o.instalatorId, powod: POWODY_STRACONEGO[o.powod as keyof typeof POWODY_STRACONEGO] });
    }, OPCJE_TX);
  } catch (e) {
    if (e instanceof BladPortfela) return { ok: false, blad: e.message };
    // Dwa równoległe kliknięcia: drugi zapis wyniku dla tego samego przydziału łamie unikalność.
    if ((e as { code?: string }).code === "P2002") return { ok: false, blad: "Wynik kontaktu został już zapisany." };
    throw e;
  }
  // Pytanie do klienta „Czy firma kontaktowała się z Tobą?” (SMS + e-mail z linkiem jednorazowym).
  await wyslijPotwierdzenie(wynikId, { teraz }).catch((e) => console.error("Pomostowe: potwierdzenie klienta:", (e as Error).message));
  const { nowy } = await przekazDalej(z.id, "STRACONY", o.zal ?? zaleznosciProdukcyjne(), o.kto);
  return { ok: true, nowy };
}

// ───────── Połączenie przychodzące (klient oddzwania na numer Piecomatu) ─────────

export type OdpowiedzRoutingu =
  | { akcja: "polacz"; numer: string; komunikatNagrywania: string | null; polaczenieId: string }
  | { akcja: "konsultant"; powod: string };

/**
 * Webhook operatora „połączenie przychodzące”: komu przekazać. Numer klienta służy tylko do wyszukania zapytania
 * (nie trafia do logów). Idempotentne po idPolaczenia – powtórzone zapytanie operatora daje tę samą odpowiedź.
 */
export async function polaczeniePrzychodzace(e: { idPolaczenia: string; numerDzwoniacego: string; kiedy: Date }, operator: OperatorPolaczen = operatorPolaczen()): Promise<OdpowiedzRoutingu> {
  const [c, pom] = await Promise.all([wczytajCentralke(db()), wczytajPomostowe(db())]);
  if (!c.wlaczony || !pom.wlaczony) return { akcja: "konsultant", powod: "połączenia pomostowe wyłączone" };
  const komunikat = nagrywajPolaczenie(c) ? c.komunikatNagrywania : null;
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`polaczenie:${e.idPolaczenia}`}))`;
    const ist = await tx.polaczenieTelefoniczne.findUnique({ where: { zewnetrzneId: e.idPolaczenia }, include: { instalator: { select: { telefon: true } } } });
    if (ist) {
      const t = ist.instalator.telefon?.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "") ?? "";
      return /^\d{9}$/.test(t) ? { akcja: "polacz", numer: `+48${t}`, komunikatNagrywania: ist.nagrywane ? komunikat : null, polaczenieId: ist.id } as const : { akcja: "konsultant", powod: "brak telefonu firmy" } as const;
    }
    const tel = normalizujTelefon(e.numerDzwoniacego);
    if (!/^\d{9}$/.test(tel)) return { akcja: "konsultant", powod: "numer zastrzeżony albo spoza Polski" } as const;
    const lista = await tx.zapytanie.findMany({ where: { telefon: tel }, orderBy: { utworzono: "desc" }, take: 10, include: { instalator: { select: { zablokowanoPrzydzialy: true, telefon: true } } } });
    const d = decyzjaRoutingu(lista.map((z) => ({ id: z.id, status: z.status, instalatorId: z.instalatorId, zanonimizowano: z.zanonimizowano, utworzono: z.utworzono, zablokowana: !!z.instalator?.zablokowanoPrzydzialy })));
    if (d.akcja === "konsultant") return d;
    const z = lista.find((x) => x.id === d.zapytanieId)!;
    const t = z.instalator?.telefon?.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "") ?? "";
    if (!/^\d{9}$/.test(t)) return { akcja: "konsultant", powod: "brak telefonu firmy" } as const;
    const przydzial = await tx.przydzialZapytania.findFirst({ where: { zapytanieId: z.id, instalatorId: d.instalatorId, wynik: "AKTYWNY" } });
    const pol = await tx.polaczenieTelefoniczne.create({
      data: { zapytanieId: z.id, instalatorId: d.instalatorId, kierunek: "przychodzace", operator: operator.nazwa, zewnetrzneId: e.idPolaczenia, rozpoczeto: e.kiedy, nagrywane: !!komunikat, kto: "klient (numer Piecomatu)", demo: operator.atrapa, przydzialId: przydzial?.id ?? null },
    });
    await log(tx, "pomostowe.przychodzace", z.id, { kto: `operator:${operator.nazwa}`, polaczenieId: pol.id, instalatorId: d.instalatorId });
    return { akcja: "polacz", numer: `+48${t}`, komunikatNagrywania: komunikat, polaczenieId: pol.id } as const;
  }, { maxWait: 10_000, timeout: 10_000 });
}

// ───────── Sprzeczności i blokada ─────────

/**
 * Nadzór po odsłuchu: firma oznaczyła „kontakt stracony”, a rozmowa wskazuje umówienie. Ostrzeżenie (e-mail) od progu
 * ostrzeżenia, blokada nowych przydziałów od progu blokady (konfiguracja). Jedna sprzeczność na połączenie.
 */
export async function oznaczSprzecznosc(o: { polaczenieId: string; opis: string; kto: string }): Promise<Wynik<{ skutek: string; liczba: number }>> {
  if (o.opis.trim().length < 10) return { ok: false, blad: "Opisz, co wskazuje nagranie (min. 10 znaków)." };
  const pom = await wczytajPomostowe(db());
  const pol = await db().polaczenieTelefoniczne.findUnique({ where: { id: o.polaczenieId }, include: { sprzecznosc: true, zapytanie: { select: { numer: true } } } });
  if (!pol) return { ok: false, blad: "Nie znaleziono połączenia." };
  if (pol.sprzecznosc) return { ok: false, blad: "Sprzeczność dla tego połączenia jest już zapisana." };
  const wynik = await db().wynikKontaktu.findFirst({ where: { zapytanieId: pol.zapytanieId, instalatorId: pol.instalatorId, wynik: "KONTAKT_STRACONY" }, orderBy: { utworzono: "desc" } });
  if (!wynik) return { ok: false, blad: "Sprzeczność dotyczy połączeń firmy, która oznaczyła „kontakt stracony” przy tym zapytaniu." };
  let liczba = 0;
  let skutek: ReturnType<typeof skutekSprzecznosci> = "brak";
  try {
    await db().$transaction(async (tx) => {
      await tx.sprzecznoscPolaczenia.create({ data: { polaczenieId: pol.id, wynikKontaktuId: wynik.id, instalatorId: pol.instalatorId, opis: o.opis.trim().slice(0, 2000), kto: o.kto, demo: pol.demo } });
      liczba = await tx.sprzecznoscPolaczenia.count({ where: { instalatorId: pol.instalatorId } });
      skutek = skutekSprzecznosci(liczba, pom);
      if (skutek === "blokada") {
        await tx.instalator.updateMany({ where: { id: pol.instalatorId, zablokowanoPrzydzialy: null }, data: { zablokowanoPrzydzialy: new Date(), powodBlokady: `Sprzeczności w oznaczeniach kontaktu: ${liczba}` } });
      }
      await log(tx, "pomostowe.sprzecznosc", pol.zapytanieId, { kto: o.kto, polaczenieId: pol.id, instalatorId: pol.instalatorId, liczba, skutek });
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, blad: "Sprzeczność dla tego połączenia jest już zapisana." };
    throw e;
  }
  if (skutek !== "brak") {
    const inst = await db().instalator.findUnique({ where: { id: pol.instalatorId }, select: { email: true } });
    if (inst?.email) await wyslijEmail({ ...sprzecznoscInstalatora({ numer: pol.zapytanie.numer, liczba, blokada: skutek === "blokada", linkPanelu: `${adresStrony()}/instalator` }), do: inst.email, instalatorId: pol.instalatorId }).catch(() => {});
  }
  return { ok: true, skutek, liczba };
}

export async function zdejmijBlokade(o: { instalatorId: string; kto: string; uzasadnienie: string }): Promise<Wynik> {
  if (o.uzasadnienie.trim().length < 5) return { ok: false, blad: "Wpisz uzasadnienie (min. 5 znaków)." };
  const n = await db().instalator.updateMany({ where: { id: o.instalatorId, zablokowanoPrzydzialy: { not: null } }, data: { zablokowanoPrzydzialy: null, powodBlokady: null } });
  if (!n.count) return { ok: false, blad: "Firma nie ma blokady." };
  await db().logAudytu.create({ data: { akcja: "pomostowe.blokada.zdjeta", obiekt: "Instalator", obiektId: o.instalatorId, zmiany: { kto: o.kto, uzasadnienie: o.uzasadnienie.trim() } } });
  return { ok: true };
}

// ───────── „Czy instalator był?” ─────────

const skrotTokenu = (t: string) => createHash("sha256").update(t).digest("hex");

/** Cron: pytanie do klienta kilka dni po terminie spotkania (tylko z e-mailem, raz na spotkanie). */
export async function wyslijPytaniaOWizyte(teraz = new Date(), limit = 50, zapytanieId?: string): Promise<number> {
  const pom = await wczytajPomostowe(db());
  if (!pom.wlaczony || pom.dniDoAnkiety == null) return 0;
  const granica = new Date(teraz.getTime() - pom.dniDoAnkiety * 86_400_000);
  const lista = await db().wynikKontaktu.findMany({
    where: { wynik: "SPOTKANIE_UMOWIONE", ankietaWyslano: null, terminSpotkania: { lte: granica }, zapytanie: { email: { not: null }, zanonimizowano: null }, ...(zapytanieId ? { zapytanieId } : {}) },
    include: { zapytanie: { select: { id: true, numer: true, imie: true, email: true } }, instalator: { select: { nazwa: true } } }, take: limit,
  });
  let ile = 0;
  for (const w of lista) {
    const token = randomBytes(24).toString("base64url");
    // Warunek na ankietaWyslano: równoległy cron nie wyśle drugi raz.
    const n = await db().wynikKontaktu.updateMany({ where: { id: w.id, ankietaWyslano: null }, data: { ankietaWyslano: teraz, ankietaSkrot: skrotTokenu(token) } });
    if (!n.count) continue;
    await wyslijEmail({ ...pytanieOWizyte({ numer: w.zapytanie.numer, imie: w.zapytanie.imie, firma: w.instalator.nazwa, termin: dataGodzina(w.terminSpotkania!), link: `${adresStrony()}/wizyta/${token}` }), do: w.zapytanie.email!, zapytanieId: w.zapytanie.id });
    ile++;
  }
  return ile;
}

export async function pytanieOWizytePoTokenie(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return db().wynikKontaktu.findUnique({ where: { ankietaSkrot: skrotTokenu(token) }, include: { instalator: { select: { nazwa: true } }, zapytanie: { select: { numer: true, zanonimizowano: true } } } });
}

/** Odpowiedź klienta (tak/nie). Pierwsza odpowiedź jest wiążąca – link działa jednorazowo. */
export async function odpowiedzOWizyte(token: string, byl: boolean): Promise<Wynik> {
  const w = await pytanieOWizytePoTokenie(token);
  if (!w || w.zapytanie.zanonimizowano) return { ok: false, blad: "Link jest nieaktualny." };
  const n = await db().wynikKontaktu.updateMany({ where: { id: w.id, ankietaOdpowiedziano: null }, data: { wizytaPotwierdzona: byl, ankietaOdpowiedziano: new Date() } });
  if (!n.count) return { ok: false, blad: "Odpowiedź została już zapisana. Dziękujemy!" };
  await db().logAudytu.create({ data: { akcja: "pomostowe.wizyta", obiekt: "Zapytanie", obiektId: w.zapytanieId, zmiany: { kto: "klient", wizytaPotwierdzona: byl } } });
  return { ok: true };
}

// ───────── Nagrania: retencja i RODO ─────────

/** Cron: nagrania starsze niż okres przechowywania. Okres pusty (null – do ustalenia z IOD) = nic nie jest kasowane. */
export async function usunStareNagrania(teraz = new Date(), limit = 500): Promise<number> {
  const pom = await wczytajPomostowe(db());
  if (pom.okresNagranDni == null) return 0;
  const granica = new Date(teraz.getTime() - pom.okresNagranDni * 86_400_000);
  const stare = await db().polaczenieTelefoniczne.findMany({ where: { nagranieUrl: { not: null }, rozpoczeto: { lt: granica } }, select: { id: true, nagranieUrl: true }, take: limit });
  if (!stare.length) return 0;
  await db().polaczenieTelefoniczne.updateMany({ where: { id: { in: stare.map((s) => s.id) } }, data: { nagranieUrl: null, nagranieUsunieto: teraz } });
  await usunNagraniaUOperatora(stare.map((s) => s.nagranieUrl!));
  await db().logAudytu.create({ data: { akcja: "pomostowe.retencja.nagrania", obiekt: "Konfiguracja", obiektId: KLUCZ_POMOSTOWYCH, zmiany: { kto: "system", usuniete: stare.length, okresDni: pom.okresNagranDni } } });
  return stare.length;
}

// ───────── Wskaźniki ─────────

export async function wskaznikiZBazy(od: Date, instalatorId?: string): Promise<Wskazniki[]> {
  const gdzie = instalatorId ? { instalatorId } : {};
  const [przydzialy, polaczenia, wyniki, sprzecznosci, potwierdzenia] = await Promise.all([
    db().przydzialZapytania.findMany({ where: { ...gdzie, przydzielono: { gte: od } }, select: { id: true, instalatorId: true, przydzielono: true, wynik: true } }),
    db().polaczenieTelefoniczne.findMany({ where: { ...gdzie, rozpoczeto: { gte: od } }, select: { instalatorId: true, przydzialId: true, rozpoczeto: true, kierunek: true } }),
    db().wynikKontaktu.findMany({ where: { ...gdzie, utworzono: { gte: od } }, select: { instalatorId: true, wynik: true, wizytaPotwierdzona: true } }),
    db().sprzecznoscPolaczenia.findMany({ where: { ...gdzie, utworzono: { gte: od } }, select: { instalatorId: true } }),
    db().potwierdzenieKlienta.findMany({ where: { ...gdzie, wyslano: { gte: od } }, select: { instalatorId: true, rodzaj: true, odpowiedz: true, spor: true, podejrzenieObejscia: true } }),
  ]);
  return wskaznikiWiarygodnosci(przydzialy, polaczenia, wyniki, sprzecznosci, potwierdzenia);
}

export type { UstawieniaPomostowe };
