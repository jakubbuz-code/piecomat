"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { KLUCZ_PROGU, naWiersz, normalizujPowiat, zapiszStawki } from "@/lib/cenniki/serwer";
import { aktualneStawki, parsujKwote } from "@/lib/cenniki/wybor";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const POWIAT = /^[\p{L} .-]{2,60}$/u;

const wpisaneZFormularza = (f: FormData) =>
  Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith("k_")).map(([k, v]) => [k.slice(2), String(v)]));

/** Cennik regionalny: województwo albo powiat (powiat nadpisuje województwo). */
export async function zapiszCennikRegionalny(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const wojewodztwoId = String(f.get("wojewodztwoId") ?? "");
  const powiat = normalizujPowiat(String(f.get("powiat") ?? ""));
  if (!(await db().wojewodztwo.findUnique({ where: { id: wojewodztwoId } }))) return { blad: "Nieznane województwo." };
  if (powiat && !POWIAT.test(powiat)) return { blad: "Nazwa powiatu: same litery, spacje i myślniki." };
  const w = await zapiszStawki({ instalatorId: null, wojewodztwoId, powiat }, wpisaneZFormularza(f), { email: s.email, uid: s.uid });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/cenniki");
  return { ok: w.zmienione ? `Zapisano zmiany: ${w.zmienione}.` : "Brak zmian do zapisania." };
}

/** Próg odchylenia (%) w Konfiguracja. Puste pole = wyłączone (null). */
export async function zapiszProgOdchylenia(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const p = parsujKwote(String(f.get("prog") ?? ""));
  if (!p.ok || (p.kwota != null && (p.kwota <= 0 || p.kwota > 1000))) return { blad: "Próg: liczba większa od 0 (w procentach) albo puste pole, aby wyłączyć." };
  const wartosc = { proc: p.kwota };
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz: KLUCZ_PROGU }, update: { wartosc, zatwierdzil: s.email }, create: { klucz: KLUCZ_PROGU, wartosc, zatwierdzil: s.email } }),
    db().logAudytu.create({ data: { akcja: "konfiguracja.progOdchyleniaCennikow", obiekt: "Konfiguracja", obiektId: KLUCZ_PROGU, uzytkownikId: s.uid, zmiany: { kto: s.email, ...wartosc } } }),
  ]);
  revalidatePath("/panel/cenniki/odchylenia");
  return { ok: p.kwota == null ? "Porównanie wyłączone." : "Zapisano próg." };
}

/** Oznaczenie stawki instalatora „do wyjaśnienia” (albo zdjęcie oznaczenia) z notatką nadzoru. */
export async function oznaczDoWyjasnienia(id: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const doWyjasnienia = f.get("doWyjasnienia") === "on";
  const notatka = String(f.get("notatka") ?? "").trim().slice(0, 500) || null;
  const r = await db().stawkaPrac.findUnique({ where: { id } });
  if (!r || !r.instalatorId) return { blad: "Nie znaleziono stawki instalatora." };
  // Oznaczać można tylko wiersz obecnie obowiązujący dla swojego klucza (nie historię ani wpis z przyszłą datą).
  const tenSamKlucz = await db().stawkaPrac.findMany({
    where: { pozycjaId: r.pozycjaId, instalatorId: r.instalatorId, wojewodztwoId: r.wojewodztwoId },
    include: { pozycja: { select: { klucz: true } }, wojewodztwo: { select: { nazwa: true } } },
  });
  const aktualny = aktualneStawki(tenSamKlucz.filter((x) => normalizujPowiat(x.powiatId) === normalizujPowiat(r.powiatId)).map(naWiersz));
  if (aktualny.length !== 1 || aktualny[0].id !== id) return { blad: "Można oznaczyć tylko aktualnie obowiązującą stawkę – odśwież stronę, bo instalator mógł ją zmienić." };
  await db().$transaction([
    db().stawkaPrac.update({ where: { id }, data: { doWyjasnienia, notatkaNadzoru: notatka } }),
    db().logAudytu.create({ data: { akcja: doWyjasnienia ? "cennik.doWyjasnienia" : "cennik.wyjasniono", obiekt: "StawkaPrac", obiektId: id, uzytkownikId: s.uid, zmiany: { kto: s.email, instalatorId: r.instalatorId, notatka } } }),
  ]);
  revalidatePath("/panel/cenniki/odchylenia");
  return { ok: doWyjasnienia ? "Oznaczono do wyjaśnienia." : "Zdjęto oznaczenie." };
}
