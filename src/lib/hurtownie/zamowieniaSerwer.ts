import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Sesja } from "@/lib/sesja";
import { wyslijEmail } from "@/lib/email/serwer";
import { zmienStatusKlientaTx } from "@/lib/sprzedaz/zmiany";
import { BladSprzedazy, OPCJE_TX, zablokujZamowienie } from "@/lib/sprzedaz/ksiega";
import { trybDemo } from "@/lib/portfel/tryb";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { adapterEmail, csvZamowienia, pozycjeZBom, schematPozycjiBom, sprawdzPrzejscie, type AdapterZamowien, type AdresDostawy, type NowaPozycja, type StatusZamowienia } from "./zamowienia";

/** Adapter wysyłki: e-mail przez skrzynkę nadawczą (dostawca e-mail na razie atrapa). API hurtowni – w przyszłości. */
export const adapterZamowien: AdapterZamowien = adapterEmail((w) => wyslijEmail({ ...w, szablon: "zamowienie_hurtowni" }));

type Wynik<T = object> = ({ ok: true } & T) | { ok: false; blad: string };

/** Sekcja 11: nic nie jest sprzedawane (ani zamawiane) bez weryfikacji konfiguracji przez instalatora. */
const ZWERYFIKOWANE = ["ZATWIERDZONA", "POPRAWIONA"] as const;

/**
 * Warunki zamówienia towaru dla zamówienia klienta – sprawdzane pod blokadą wiersza zamówienia klienta (w transakcji):
 * status OPLACONE, brak innego aktywnego zamówienia w hurtowni, żadnej wpłaty testowej poza trybem demo.
 */
export async function sprawdzZamowienieKlientaTx(tx: Prisma.TransactionClient, zamowienieKlientaId: string, pominZamowienieHurtowniId?: string) {
  await zablokujZamowienie(tx, zamowienieKlientaId);
  const zk = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: zamowienieKlientaId }, select: { status: true } });
  if (zk.status !== "OPLACONE") throw new BladSprzedazy("KONFLIKT", "Do hurtowni zamawiamy dopiero opłacone w całości zamówienie klienta (status zmienił się – odśwież stronę).");
  const aktywne = await tx.zamowienieHurtowni.findMany({
    where: { zamowienieKlientaId, status: { not: "ANULOWANE" }, ...(pominZamowienieHurtowniId ? { id: { not: pominZamowienieHurtowniId } } : {}) },
    select: { numer: true },
  });
  if (aktywne.length) throw new BladSprzedazy("KONFLIKT", `Zamówienie w hurtowni już istnieje (${aktywne.map((x) => x.numer).join(", ")}).`);
  const testowe = await tx.platnoscKlienta.count({ where: { zamowienieId: zamowienieKlientaId, status: "OPLACONA", testowa: true } });
  if (testowe > 0 && !trybDemo()) {
    throw new BladSprzedazy("KONFLIKT", "Zamówienie opłacono płatnością testową (atrapa operatora) – poza trybem demo nie zamawiamy towaru w hurtowni.");
  }
}

const wpisHistorii = (status: StatusZamowienia, s: Sesja, uwaga?: string) => ({ status, kto: s.email, kiedy: new Date().toISOString(), ...(uwaga ? { uwaga } : {}) });

/** Ostatnia cena zakupu netto produktów w danej hurtowni (obowiazujeOd ≤ teraz; remis dat → nowszy wpis). */
async function cenyHurtowni(hurtowniaId: string, produktIds: string[]): Promise<Map<string, number>> {
  const ceny = await db().cena.findMany({
    where: { hurtowniaId, produktId: { in: produktIds }, zakupNetto: { not: null }, obowiazujeOd: { lte: new Date() } },
    orderBy: [{ obowiazujeOd: "desc" }, { utworzono: "desc" }], select: { produktId: true, zakupNetto: true },
  });
  const m = new Map<string, number>();
  for (const c of ceny) if (!m.has(c.produktId)) m.set(c.produktId, c.zakupNetto!.toNumber());
  return m;
}

export async function utworzZamowienie(a: { numerZapytania: string; hurtowniaId: string; sesja: Sesja; zamowienieKlienta?: { id: string; adres: AdresDostawy } }): Promise<Wynik<{ id: string }>> {
  const [q, h] = await Promise.all([
    db().zapytanie.findUnique({ where: { numer: a.numerZapytania.trim() }, select: { id: true, numer: true, bom: true, konfiguracjaStatus: true, demo: true } }),
    db().hurtownia.findUnique({ where: { id: a.hurtowniaId } }),
  ]);
  if (!q) return { ok: false, blad: "Nie znaleziono zapytania o takim numerze." };
  if (!h || !h.aktywna) return { ok: false, blad: "Wybierz aktywną hurtownię." };
  if (!(ZWERYFIKOWANE as readonly string[]).includes(q.konfiguracjaStatus)) return { ok: false, blad: "Konfiguracja zapytania nie jest zweryfikowana przez instalatora – zamówienie niemożliwe." };
  const bom = Array.isArray(q.bom) ? q.bom : [];
  const slugi = bom.map((b) => schematPozycjiBom.safeParse(b)).flatMap((r) => (r.success && r.data.slug ? [r.data.slug] : []));
  const produkty = await db().produkt.findMany({ where: { slug: { in: slugi } }, select: { id: true, slug: true, ean: true, kodProducenta: true } });
  const ceny = await cenyHurtowni(h.id, produkty.map((p) => p.id));
  const { pozycje, bledy } = pozycjeZBom(q.bom, produkty, ceny);
  if (!pozycje.length) return { ok: false, blad: bledy.join(" ") || "Brak pozycji do zamówienia." };
  const z = await db().$transaction(async (tx) => {
    if (a.zamowienieKlienta) await sprawdzZamowienieKlientaTx(tx, a.zamowienieKlienta.id);
    const [{ nextval }] = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('zamowienie_hurtowni_numer_seq')`;
    const numer = `ZH-${dzienWarszawa().slice(0, 4)}-${String(nextval).padStart(5, "0")}`;
    const r = await tx.zamowienieHurtowni.create({
      data: {
        numer, hurtowniaId: h.id, zapytanieId: q.id, utworzyl: a.sesja.email, demo: q.demo || h.demo,
        zamowienieKlientaId: a.zamowienieKlienta?.id ?? null, adresDostawy: (a.zamowienieKlienta?.adres ?? undefined) as Prisma.InputJsonValue | undefined,
        notatka: bledy.length ? bledy.join(" ") : null,
        historia: [wpisHistorii("SZKIC", a.sesja, `z BOM zapytania ${q.numer}`)] as Prisma.InputJsonValue,
        pozycje: { create: pozycje.map((p) => ({ ...p })) },
      },
    });
    await tx.logAudytu.create({ data: { akcja: "zamowienieHurtowni.utworzenie", obiekt: "ZamowienieHurtowni", obiektId: r.id, uzytkownikId: a.sesja.uid, zmiany: { kto: a.sesja.email, numer, zapytanie: q.numer, hurtownia: h.nazwa, pozycji: pozycje.length } } });
    return r;
  }, OPCJE_TX).catch((e) => { if (e instanceof BladSprzedazy) return e; throw e; });
  if (z instanceof BladSprzedazy) return { ok: false, blad: z.message };
  return { ok: true, id: z.id };
}

const naPozycje = (p: { produktId: string | null; nazwa: string; ilosc: { toNumber(): number }; jednostka: string; ean: string | null; kodProducenta: string | null; cenaZakupuNetto: { toNumber(): number } | null; uwaga: string | null }): NowaPozycja => ({
  produktId: p.produktId, nazwa: p.nazwa, ilosc: p.ilosc.toNumber(), jednostka: p.jednostka, ean: p.ean, kodProducenta: p.kodProducenta,
  cenaZakupuNetto: p.cenaZakupuNetto?.toNumber() ?? null, uwaga: p.uwaga,
});

export async function zamowienieZPozycjami(id: string) {
  const z = await db().zamowienieHurtowni.findUnique({ where: { id }, include: { pozycje: { orderBy: { id: "asc" } }, hurtownia: true, zapytanie: { select: { numer: true } }, zamowienieKlienta: { select: { id: true, numer: true, status: true } } } });
  return z && { ...z, pozycjeNowe: z.pozycje.map(naPozycje) };
}

export async function zmienStatusZamowienia(id: string, na: StatusZamowienia, s: Sesja, uwaga?: string): Promise<Wynik<{ komunikat?: string }>> {
  const z = await zamowienieZPozycjami(id);
  if (!z) return { ok: false, blad: "Nie znaleziono zamówienia." };
  const p = sprawdzPrzejscie(z.status, na, { pozycji: z.pozycje.length, bezCeny: z.pozycjeNowe.filter((x) => x.cenaZakupuNetto == null).length });
  if (!p.ok) return p;
  if (na === "WYSLANE") return wyslijZamowienie(z, s, uwaga);
  const historia = [...((z.historia as unknown[]) ?? []), wpisHistorii(na, s, uwaga?.trim().slice(0, 300) || undefined)];
  const zmieniono = await db().$transaction(async (tx) => {
    const r = await tx.zamowienieHurtowni.updateMany({ where: { id, status: z.status }, data: { status: na, historia: historia as Prisma.InputJsonValue } });
    if (!r.count) return false;
    await tx.logAudytu.create({ data: { akcja: "zamowienieHurtowni.status", obiekt: "ZamowienieHurtowni", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: z.status, po: na } } });
    return true;
  }, OPCJE_TX);
  if (!zmieniono) return { ok: false, blad: "Status zmienił się w międzyczasie – odśwież stronę." };
  return { ok: true };
}

type ZamowienieZPozycjami = NonNullable<Awaited<ReturnType<typeof zamowienieZPozycjami>>>;

/**
 * Wysłanie do hurtowni. Przejście rezerwowane warunkowym updateMany (pod blokadą zamówienia klienta, przy statusie
 * OPLACONE) PRZED wysyłką e-maila – dwa równoległe kliknięcia nie wyślą zamówienia dwa razy. Nieudana wysyłka cofa
 * rezerwację; udana – zamówienie klienta przechodzi na „zamówione”.
 */
async function wyslijZamowienie(z: ZamowienieZPozycjami, s: Sesja, uwaga?: string): Promise<Wynik<{ komunikat?: string }>> {
  const id = z.id;
  const historiaPrzed = (z.historia as unknown[]) ?? [];
  const rezerwacja = await db().$transaction(async (tx) => {
    if (z.zamowienieKlientaId) await sprawdzZamowienieKlientaTx(tx, z.zamowienieKlientaId, id);
    const r = await tx.zamowienieHurtowni.updateMany({
      where: { id, status: z.status },
      data: { status: "WYSLANE", historia: [...historiaPrzed, wpisHistorii("WYSLANE", s, uwaga?.trim().slice(0, 300) || undefined)] as Prisma.InputJsonValue },
    });
    return r.count > 0;
  }, OPCJE_TX).catch((e) => { if (e instanceof BladSprzedazy) return e; throw e; });
  if (rezerwacja instanceof BladSprzedazy) return { ok: false, blad: rezerwacja.message };
  if (!rezerwacja) return { ok: false, blad: "Status zmienił się w międzyczasie – odśwież stronę." };

  let w: { ok: boolean; komunikat: string };
  try {
    w = await adapterZamowien.wyslij({
      numer: z.numer, csv: csvZamowienia({ numer: z.numer, pozycje: z.pozycjeNowe }), hurtownia: z.hurtownia.nazwa, adresEmail: z.hurtownia.email,
      adresDostawy: (z.adresDostawy as AdresDostawy | null) ?? null, zapytanieId: z.zapytanieId,
    });
  } catch (e) {
    w = { ok: false, komunikat: `Nie udało się wysłać zamówienia: ${(e as Error).message.split("\n")[0].slice(0, 200)}` };
  }
  if (!w.ok) {
    // Cofnięcie rezerwacji: zamówienie wraca do poprzedniego statusu (wpis w historii z przyczyną).
    await db().$transaction(async (tx) => {
      const r = await tx.zamowienieHurtowni.updateMany({
        where: { id, status: "WYSLANE" },
        data: { status: z.status, historia: [...historiaPrzed, wpisHistorii(z.status, s, `wysyłka nieudana: ${w.komunikat}`.slice(0, 300))] as Prisma.InputJsonValue },
      });
      if (r.count) await tx.logAudytu.create({ data: { akcja: "zamowienieHurtowni.wysylka.nieudana", obiekt: "ZamowienieHurtowni", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, komunikat: w.komunikat } } });
    }, OPCJE_TX);
    return { ok: false, blad: w.komunikat };
  }
  const komunikat = w.komunikat;
  let ostrzezenie: string | undefined;
  await db().$transaction(async (tx) => {
    const historia = [...historiaPrzed, wpisHistorii("WYSLANE", s, [uwaga?.trim().slice(0, 300), komunikat].filter(Boolean).join(" ") || undefined)];
    await tx.zamowienieHurtowni.updateMany({ where: { id, status: "WYSLANE" }, data: { historia: historia as Prisma.InputJsonValue } });
    await tx.logAudytu.create({ data: { akcja: "zamowienieHurtowni.status", obiekt: "ZamowienieHurtowni", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, przed: z.status, po: "WYSLANE", adapter: adapterZamowien.nazwa } } });
    // Wysłanie zamówienia do hurtowni = zamówienie klienta „zamówione” (status widoczny u klienta, instalatora i w CRM).
    if (z.zamowienieKlientaId) {
      const k = await zmienStatusKlientaTx(tx, { zamowienieId: z.zamowienieKlientaId, z: ["OPLACONE"], na: "ZAMOWIONE", kto: s.email, uwaga: `zamówienie ${z.numer} w hurtowni ${z.hurtownia.nazwa}` });
      if (!k.zmieniono) ostrzezenie = `Uwaga: status zamówienia klienta zmienił się w trakcie wysyłki (${k.przed ?? "?"}) – sprawdź zamówienie.`;
    }
  }, OPCJE_TX);
  return { ok: true, komunikat: [komunikat, ostrzezenie].filter(Boolean).join(" ") };
}
