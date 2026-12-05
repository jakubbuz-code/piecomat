import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { StatusZapytania } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { przekazDalej, zakonczPrzydzial } from "@/lib/czasReakcji/serwer";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { BladPortfela, OPCJE_TX, pobierzOplate, zwrocOplate } from "@/lib/portfel/ksiega";
import { wczytajPortfel } from "@/lib/portfel/serwer";
import { cenaZapytania } from "@/lib/portfel/ustawienia";
import { trybDemo } from "@/lib/portfel/tryb";
import { operatorVoip } from "@/lib/centralka/operator";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";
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
  // Przyjęcie zapytania (wyjście ze statusu PRZYDZIELONE) pobiera opłatę z portfela (15i), gdy rozliczenia są włączone.
  const przyjecie = z.status === "PRZYDZIELONE";
  const zamkniecie = nowy === "WYGRANA" || nowy === "PRZEGRANA";
  let doZwolnienia = null as string | null; // ustawiane w transakcji
  try {
    await db().$transaction(async (tx) => {
      const przyjeto = z.przyjeto ?? (przyjecie ? new Date() : null);
      if (przyjecie) {
        // Warunek na status chroni przed podwójnym przyjęciem (dwa kliknięcia, panel i API naraz).
        const n = await tx.zapytanie.updateMany({ where: { id: z.id, status: "PRZYDZIELONE", instalatorId }, data: { status: nowy, przyjeto } });
        if (!n.count) throw new BladPortfela("KONFLIKT_KLUCZA", "Zapytanie zostało już przyjęte albo przekazane dalej.");
        await zakonczPrzydzial(tx, z.id, "PRZYJETY");
        // Ustawienia i cena firmy czytane w tej samej transakcji co opłata (spójność ze zmianą ceny w trakcie).
        const u = await wczytajPortfel(tx);
        const inst = await tx.instalator.findUnique({ where: { id: instalatorId }, select: { cenaZapytaniaGrosze: true } });
        const op = await pobierzOplate(tx, { zapytanieId: z.id, numer: z.numer, instalatorId, cenaGrosze: cenaZapytania(u, inst?.cenaZapytaniaGrosze), blokadaUjemnegoSalda: u.blokadaUjemnegoSalda, kto, demo: trybDemo() });
        if (op?.nowy) await log(tx, "portfel.oplata", z.id, { kto, instalatorId, kwotaGrosze: op.wpis.kwotaGrosze, saldoPoGrosze: String(op.wpis.saldoPoGrosze) });
      } else {
        await tx.zapytanie.update({ where: { id: z.id }, data: { status: nowy, przyjeto } });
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
      return { ok: false, blad: e.kod === "BRAK_SRODKOW" ? "Brak wystarczających środków w portfelu. Doładuj portfel, aby przyjąć zapytanie." : e.message };
    }
    throw e;
  }
  // Zwolnienie numeru u operatora po zapisie w bazie; błąd operatora nie cofa zmiany statusu (webhook i tak ignoruje zwolnione numery).
  if (doZwolnienia) await operatorVoip().zwolnijNumer(doZwolnienia).catch((e) => console.error("Centralka: nie udało się zwolnić numeru pośredniczącego u operatora.", (e as Error).message));
  // Statystyka ścieżki po zatwierdzeniu transakcji – jej błąd nie cofa przyjęcia (zapiszZdarzenie ma własny try/catch).
  if (przyjecie) await zapiszZdarzenie("PRZYJETE", { kategoria: z.kategoria, wojewodztwo: z.wojewodztwo });
  return { ok: true, poprzedni: z.status };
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

/** Weryfikacja konfiguracji przez instalatora (sekcja 11): zatwierdzenie, poprawka z opisem albo oględziny. Historia w logu. */
export async function weryfikujKonfiguracje(instalatorId: string, numer: string, decyzja: DecyzjaKonfiguracji, uwagi: string, kto: string): Promise<Wynik> {
  const z = await mojeZapytanie(instalatorId, numer);
  if (!z) return { ok: false, blad: "Nie znaleziono zapytania." };
  const w = decyzjaKonfiguracji(z.status, decyzja, uwagi);
  if (!w.ok) return w;
  await db().$transaction(async (tx) => {
    await tx.zapytanie.update({ where: { id: z.id }, data: { konfiguracjaStatus: decyzja, konfiguracjaUwagi: uwagi.trim() || null } });
    await log(tx, "zapytanie.konfiguracja", z.id, { kto, przed: z.konfiguracjaStatus, po: decyzja, uwagi: uwagi.trim() || null });
  });
  return { ok: true };
}
