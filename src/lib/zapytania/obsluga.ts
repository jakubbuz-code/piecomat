import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { StatusZapytania } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { przekazDalej, zakonczPrzydzial } from "@/lib/czasReakcji/serwer";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { dostarczKontakt } from "@/lib/leady/przyjmij";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import { BladPortfela, OPCJE_TX, pobierzOplate, zwrocOplate } from "@/lib/portfel/ksiega";
import { wczytajPortfel } from "@/lib/portfel/serwer";
import { CENA_DO_USTALENIA, cenaDoUstalenia, cenaZapytania } from "@/lib/portfel/ustawienia";
import { trybDemo } from "@/lib/portfel/tryb";
import { operatorVoip } from "@/lib/centralka/operator";
import { wczytajPomostowe } from "@/lib/centralka/baza";
import { bezPrzyjecia, oplataPrzy } from "@/lib/centralka/pomostowe";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";
import { BladSprzedazy, zablokujZamowienie } from "@/lib/sprzedaz/ksiega";
import { zmienStatusKlientaTx } from "@/lib/sprzedaz/zmiany";
import { poprawBom } from "./konfiguracja";
import { stanUmowy } from "@/lib/zgody/umowa";
import { saldo } from "@/lib/portfel/ksiega";
import { decyzjaKonfiguracji, mozeZglosic, przejscie, sprawdzPowod, type DecyzjaKonfiguracji, type Wynik } from "./przejscia";

/**
 * Operacje instalatora i nadzoru na zapytaniach zapisanych w bazie.
 * Wspólne dla panelu i API, żeby reguły były w jednym miejscu.
 * `kto`: e-mail zalogowanego użytkownika albo „api:<instalatorId>”.
 */

const log = (tx: Prisma.TransactionClient, akcja: string, obiektId: string, zmiany: Record<string, unknown>) =>
  tx.logAudytu.create({ data: { akcja, obiekt: "Zapytanie", obiektId, zmiany: zmiany as Prisma.InputJsonValue } });

async function mojeZapytanie(instalatorId: string, numer: string) {
  const z = await db().zapytanie.findUnique({ where: { numer }, include: { zgloszenie: true } });
  // Cudze i nieistniejące zapytania wyglądają tak samo: „nie znaleziono”.
  return z && z.instalatorId === instalatorId ? z : null;
}

/** Cena za umówione spotkanie dla firmy [grosze] albo null (rozliczenia wyłączone albo cena do ustalenia w umowie). */
export async function cenaPrzyjecia(instalatorId: string): Promise<number | null> {
  const [u, inst] = await Promise.all([wczytajPortfel(), db().instalator.findUnique({ where: { id: instalatorId }, select: { cenaZapytaniaGrosze: true } })]);
  return cenaZapytania(u, inst?.cenaZapytaniaGrosze);
}

/** Informacje do przycisku „Przyjmij” (AUD-034): cena, saldo, czy umowa zaakceptowana (AUD-036). */
export async function warunkiPrzyjecia(instalatorId: string): Promise<{ cenaGrosze: number | null; saldoGrosze: number; umowaZaakceptowana: boolean }> {
  const [cenaGrosze, s, umowa] = await Promise.all([cenaPrzyjecia(instalatorId), saldo(db(), instalatorId), stanUmowy(instalatorId)]);
  return { cenaGrosze, saldoGrosze: Number(s), umowaZaakceptowana: umowa.zaakceptowana };
}

export const BRAK_UMOWY = "Aby przyjmować zapytania i oznaczać płatne umówione spotkania, zaakceptuj aktualną umowę z Piecomatem (menu „Umowa z Piecomatem”).";

export async function zmienStatus(instalatorId: string, numer: string, nowy: StatusZapytania, kto: string, powod?: string): Promise<Wynik & { poprzedni?: StatusZapytania }> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const w = przejscie(z.status, nowy);
  if (!w.ok) return w;
  if (nowy === "ODRZUCONE" && !powod?.trim()) return { ok: false, blad: "Odrzucenie wymaga powodu." };

  if (nowy === "ODRZUCONE") {
    await db().logAudytu.create({ data: { akcja: "zapytanie.odrzucenie", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto, instalatorId, powod } } });
    // Odrzucone zapytanie przechodzi do kolejnego instalatora z regionu albo do kolejki ręcznej (moduł 15a).
    await przekazDalej(z.id, "ODRZUCONY", zaleznosciProdukcyjne(), kto);
    return { ok: true, poprzedni: z.status };
  }
  // Przyjęcie zapytania = wyjście ze statusu PRZYDZIELONE. Opłata (15i) – patrz platnyKrok niżej.
  const przyjecie = z.status === "PRZYDZIELONE";
  // Połączenia pomostowe (tryb za_spotkanie / za_rozmowe): zapytania się nie przyjmuje – instalator dzwoni przez centralkę
  // i oznacza „spotkanie umówione” (opłata i kontakt) albo „kontakt stracony”. Panel i API – ta sama reguła.
  const pom = await wczytajPomostowe(db());
  if (przyjecie && bezPrzyjecia(pom)) return { ok: false, blad: "W trybie połączeń pomostowych zadzwoń do klienta przez centralkę i oznacz „Spotkanie umówione” albo „Kontakt stracony”." };
  // Model rozliczeń (decyzja Kuby 19.12.2026): opłata za umówione spotkanie. Bez modułu pomostowego „spotkanie
  // umówione” to pierwsze przejście w status „Oględziny”; przyjęcie zapytania jest bezpłatne.
  const spotkanie = nowy === "OGLEDZINY" && !pom.wlaczony;
  const platnyKrok = (przyjecie && oplataPrzy(pom, "przyjecie")) || (spotkanie && oplataPrzy(pom, "spotkanie"));
  // Rozliczenia włączone, a cena za spotkanie nieznana → blokada z komunikatem (nie działamy za darmo ani na zgadywanej kwocie).
  if (przyjecie || spotkanie) {
    const [u, inst] = await Promise.all([wczytajPortfel(), db().instalator.findUnique({ where: { id: instalatorId }, select: { cenaZapytaniaGrosze: true } })]);
    if (cenaDoUstalenia(u, inst?.cenaZapytaniaGrosze)) return { ok: false, blad: CENA_DO_USTALENIA };
  }
  // AUD-036: płatnego zapytania nie przyjmie ani płatnego spotkania nie oznaczy firma bez zaakceptowanej umowy (panel i API).
  if ((przyjecie || platnyKrok) && (await cenaPrzyjecia(instalatorId)) != null && !(await stanUmowy(instalatorId)).zaakceptowana) {
    return { ok: false, blad: BRAK_UMOWY };
  }
  const zamkniecie = nowy === "WYGRANA" || nowy === "PRZEGRANA";
  let doZwolnienia = null as string | null; // ustawiane w transakcji
  try {
    await db().$transaction(async (tx) => {
      const przyjeto = z.przyjeto ?? (przyjecie ? new Date() : null);
      if (przyjecie) {
        // Warunek na status chroni przed podwójnym przyjęciem (dwa kliknięcia, panel i API naraz).
        const n = await tx.zapytanie.updateMany({ where: { id: z.id, status: "PRZYDZIELONE", instalatorId }, data: { status: nowy, przyjeto } });
        if (!n.count) throw new BladPortfela("KONFLIKT_KLUCZA", "Zapytanie zostało już przyjęte albo przekazane dalej.");
        // Połączenia pomostowe w trybie „za_przyjecie”: przydział trwa dalej – termin dotyczy umówienia spotkania.
        if (!pom.wlaczony) await zakonczPrzydzial(tx, z.id, "PRZYJETY");
      } else {
        await tx.zapytanie.update({ where: { id: z.id }, data: { status: nowy, przyjeto } });
      }
      if (platnyKrok) {
        // Ustawienia i cena firmy czytane w tej samej transakcji co opłata (spójność ze zmianą ceny w trakcie).
        // Opłata idempotentna (klucz: zapytanie + firma) – powrót do „Oględzin” nie pobiera drugi raz.
        const u = await wczytajPortfel(tx);
        const inst = await tx.instalator.findUnique({ where: { id: instalatorId }, select: { cenaZapytaniaGrosze: true } });
        const op = await pobierzOplate(tx, { zapytanieId: z.id, numer: z.numer, instalatorId, cenaGrosze: cenaZapytania(u, inst?.cenaZapytaniaGrosze), blokadaUjemnegoSalda: u.blokadaUjemnegoSalda, kto, demo: trybDemo() });
        if (op?.nowy) await log(tx, "portfel.oplata", z.id, { kto, instalatorId, kwotaGrosze: op.wpis.kwotaGrosze, saldoPoGrosze: String(op.wpis.saldoPoGrosze), za: "umówione spotkanie" });
      }
      if (zamkniecie) {
        // Zamknięte zapytanie: numer pośredniczący centralki (15j) przestaje przekierowywać połączenia.
        const np = await tx.numerPosredniczacy.findUnique({ where: { zapytanieId: z.id } });
        if (np && !np.zwolniono) {
          await tx.numerPosredniczacy.update({ where: { id: np.id }, data: { zwolniono: new Date() } });
          doZwolnienia = np.numer;
        }
      }
      await log(tx, "zapytanie.status", z.id, { kto, przed: z.status, po: nowy, powod: powod ?? null });
    }, OPCJE_TX);
  } catch (e) {
    if (e instanceof BladPortfela) {
      return { ok: false, blad: e.kod === "BRAK_SRODKOW" ? "Brak wystarczających środków w portfelu. Doładuj portfel, aby oznaczyć umówione spotkanie." : e.message };
    }
    throw e;
  }
  // Zwolnienie numeru u operatora po zapisie w bazie; błąd operatora nie cofa zmiany statusu (webhook i tak ignoruje zwolnione numery).
  if (doZwolnienia) await operatorVoip().zwolnijNumer(doZwolnienia).catch((e) => console.error("Centralka: nie udało się zwolnić numeru pośredniczącego u operatora.", (e as Error).message));
  // Statystyka ścieżki po zatwierdzeniu transakcji – jej błąd nie cofa przyjęcia (zapiszZdarzenie ma własny try/catch).
  if (przyjecie) {
    await zapiszZdarzenie("PRZYJETE", { kategoria: z.kategoria, wojewodztwo: z.wojewodztwo, przebieg: z.przebiegLejka });
    await wyslijKontaktPoPrzyjeciu(z.id);
  }
  return { ok: true, poprzedni: z.status };
}

/**
 * Druga faza dostarczania leada (AUD-006): dopiero po przyjęciu i pobraniu opłaty pełny lead z kontaktem trafia
 * do integracji instalatora (webhook/CRM). Błąd wysyłki nie cofa przyjęcia – dostarczenie ma własną kolejkę ponowień,
 * a kontakt jest i tak widoczny w panelu oraz w API v1.
 */
async function wyslijKontaktPoPrzyjeciu(zapytanieId: string) {
  try {
    const zapisane = await magazynPrisma().pobierzZapytanie(zapytanieId);
    if (zapisane) await dostarczKontakt(zapisane, zaleznosciProdukcyjne());
  } catch (e) {
    console.error("Dostarczenie kontaktu po przyjęciu:", e instanceof Error ? e.message : e);
  }
}

export async function zglosNiepoprawne(instalatorId: string, numer: string, powod: string, opis: string, kto: string): Promise<Wynik> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const m = mozeZglosic(z.status, Boolean(z.zgloszenie));
  if (!m.ok) return m;
  const p = sprawdzPowod(powod, opis);
  if (!p.ok) return p;
  await db().$transaction(async (tx) => {
    await tx.zgloszenieNiepoprawne.create({ data: { zapytanieId: z.id, instalatorId, powod, opis: opis.trim() || null, zglosil: kto } });
    await log(tx, "zapytanie.zgloszenie", z.id, { kto, powod });
  });
  return { ok: true };
}

export async function rozpatrzZgloszenie(id: string, decyzja: "UZNANE" | "ODRZUCONE", uzasadnienie: string, kto: string): Promise<Wynik> {
  if (uzasadnienie.trim().length < 5) return { ok: false, blad: "Wpisz uzasadnienie decyzji (instalator je zobaczy)." };
  const zg = await db().zgloszenieNiepoprawne.findUnique({ where: { id } });
  if (!zg) return { ok: false, blad: "Nie znaleziono zgłoszenia." };
  if (zg.status !== "OCZEKUJE") return { ok: false, blad: "Zgłoszenie zostało już rozpatrzone." };
  const rozpatrzone = await db().$transaction(async (tx) => {
    // Warunek na status: równoległe decyzje nie rozpatrzą (i nie zwrócą) dwa razy.
    const n = await tx.zgloszenieNiepoprawne.updateMany({ where: { id, status: "OCZEKUJE" }, data: { status: decyzja, uzasadnienie: uzasadnienie.trim(), rozpatrzyl: kto, rozpatrzono: new Date() } });
    if (!n.count) return false;
    // Uznane zgłoszenie zwraca pobraną opłatę do portfela (15i). Brak opłaty (rozliczenia wyłączone) = brak zwrotu.
    const zwrot = decyzja === "UZNANE"
      ? await zwrocOplate(tx, { zapytanieId: zg.zapytanieId, numer: (await tx.zapytanie.findUniqueOrThrow({ where: { id: zg.zapytanieId }, select: { numer: true } })).numer, instalatorId: zg.instalatorId, zgloszenieId: id, kto })
      : null;
    await tx.logAudytu.create({ data: { akcja: `zgloszenie.${decyzja.toLowerCase()}`, obiekt: "ZgloszenieNiepoprawne", obiektId: id, zmiany: { kto, uzasadnienie: uzasadnienie.trim(), zwrotGrosze: zwrot?.wpis.kwotaGrosze ?? null } } });
    return true;
  }, OPCJE_TX);
  if (!rozpatrzone) return { ok: false, blad: "Zgłoszenie zostało już rozpatrzone." };
  return { ok: true };
}

/** Zmiany BOM z formularza poprawki: ilości pozycji i nowe pozycje wskazane slugiem produktu z bazy. */
export interface ZmianyBomFormularza { ilosci: (number | null)[]; dodaj: { slug: string; ilosc: number; rodzaj: "urzadzenie" | "osprzet" | "komin" }[] }

/**
 * Weryfikacja konfiguracji przez instalatora (sekcja 11): zatwierdzenie, poprawka (opis i/lub zmiany BOM) albo oględziny.
 * Historia w logu (kto, kiedy, co – także lista zmian BOM). Etap 15: zmiana konfiguracji przed płatnością anuluje
 * nieopłacone zamówienie klienta i jego oczekujące płatności; po wpłacie konfiguracji nie można już zmienić.
 */
export async function weryfikujKonfiguracje(instalatorId: string, numer: string, decyzja: DecyzjaKonfiguracji, uwagi: string, kto: string, zmianyBom?: ZmianyBomFormularza): Promise<Wynik> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const zmianaBomu = !!zmianyBom && (zmianyBom.dodaj.length > 0 || zmianyBom.ilosci.some((n) => n != null));
  if (zmianaBomu && decyzja !== "POPRAWIONA") return { ok: false, blad: "Zmiany zestawu zapisuje się jako „poprawioną konfigurację”." };
  const w = decyzjaKonfiguracji(z.status, decyzja, uwagi, zmianaBomu);
  if (!w.ok) return w;
  // Nowe pozycje BOM rozwiązane z bazy przed transakcją; sam BOM i status – ponownie pod blokadą.
  type NowaPozycjaBom = { slug: string; nazwa: string; ilosc: number; jednostka: string; rodzaj: "urzadzenie" | "osprzet" | "komin" };
  const dodaj: NowaPozycjaBom[] = [];
  if (zmianaBomu) {
    const slugi = zmianyBom!.dodaj.map((d) => d.slug.trim()).filter(Boolean);
    const produkty = slugi.length ? await db().produkt.findMany({ where: { slug: { in: slugi } }, include: { producent: { select: { nazwa: true } } } }) : [];
    for (const d of zmianyBom!.dodaj) {
      const p = produkty.find((x) => x.slug === d.slug.trim());
      if (!p) return { ok: false, blad: `Nie znaleziono produktu „${d.slug}” w bazie.` };
      dodaj.push({ slug: p.slug, nazwa: `${p.producent.nazwa} ${p.model}`, ilosc: d.ilosc, jednostka: "szt.", rodzaj: d.rodzaj });
    }
    const r = poprawBom(z.bom, { ilosci: zmianyBom!.ilosci, dodaj });
    if (!r.ok) return r;
  }
  try {
    await db().$transaction(async (tx) => {
      // Ta sama blokada co przy rozpoczęciu płatności (sprzedaz/serwer.ts): zmiana konfiguracji i płatność się serializują.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sprzedaz:${z.id}`}))`;
      const q = await tx.zapytanie.findUniqueOrThrow({ where: { id: z.id }, select: { status: true, bom: true, konfiguracjaStatus: true } });
      const wt = decyzjaKonfiguracji(q.status, decyzja, uwagi, zmianaBomu);
      if (!wt.ok) throw new BladSprzedazy("KONFLIKT", wt.blad);
      let nowyBom: unknown[] | null = null;
      let opisBom: string[] = [];
      if (zmianaBomu) {
        const r = poprawBom(q.bom, { ilosci: zmianyBom!.ilosci, dodaj });
        if (!r.ok) throw new BladSprzedazy("KONFLIKT", r.blad);
        nowyBom = r.bom;
        opisBom = r.opis;
      }
      const zam = await tx.zamowienieKlienta.findUnique({ where: { zapytanieId: z.id }, select: { id: true } });
      if (zam) {
        await zablokujZamowienie(tx, zam.id);
        const teraz = await tx.zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id }, select: { status: true } });
        if (teraz.status !== "OCZEKUJE_NA_PLATNOSC" && teraz.status !== "ANULOWANE") {
          throw new BladSprzedazy("KONFLIKT", "Klient wpłacił już za ten zestaw – konfiguracji nie można zmienić. Skontaktuj się z nadzorem (zwrot / korekta zamówienia).");
        }
        if (teraz.status === "OCZEKUJE_NA_PLATNOSC") {
          await tx.platnoscKlienta.updateMany({ where: { zamowienieId: zam.id, status: "OCZEKUJE" }, data: { status: "ANULOWANA" } });
          await zmienStatusKlientaTx(tx, { zamowienieId: zam.id, z: ["OCZEKUJE_NA_PLATNOSC"], na: "ANULOWANE", kto, uwaga: "konfiguracja zmieniona przez instalatora – zamówienie do ponownego przygotowania" });
        }
      }
      await tx.zapytanie.update({ where: { id: z.id }, data: { konfiguracjaStatus: decyzja, konfiguracjaUwagi: uwagi.trim() || null, ...(nowyBom ? { bom: nowyBom as Prisma.InputJsonValue } : {}) } });
      await log(tx, "zapytanie.konfiguracja", z.id, { kto, przed: q.konfiguracjaStatus, po: decyzja, uwagi: [uwagi.trim(), ...opisBom].filter(Boolean).join("; ") || null, ...(nowyBom ? { bomPrzed: q.bom, bomPo: nowyBom } : {}) });
    }, OPCJE_TX);
  } catch (e) {
    if (e instanceof BladSprzedazy) return { ok: false, blad: e.message };
    throw e;
  }
  return { ok: true };
}
