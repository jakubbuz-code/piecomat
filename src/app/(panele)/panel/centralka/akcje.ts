"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { losowySekret, zaszyfruj } from "@/lib/sekrety";
import type { StanAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { wczytajCentralke } from "@/lib/centralka/baza";
import { KLUCZ_CENTRALKI, sprawdzCentralke, type UstawieniaCentralki } from "@/lib/centralka/ustawienia";
import { zapiszUstawieniaModulu } from "@/lib/moduly/zapis";
import { oznaczSprzecznosc, zapiszPomostowe, zdejmijBlokade } from "@/lib/centralka/pomostoweBaza";
import { rozpatrzPotwierdzenie } from "@/lib/centralka/potwierdzenieBaza";

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}

const bezSekretu = (u: UstawieniaCentralki) => ({ ...u, sekretWebhooka: u.sekretWebhooka ? "[ustawiony]" : null });

export async function zapiszCentralke(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const obecne = await wczytajCentralke(db());
  const u: UstawieniaCentralki = {
    ...obecne,
    wlaczony: f.get("wlaczony") === "on",
    nagrywanie: f.get("nagrywanie") === "on",
    komunikatNagrywania: String(f.get("komunikat") ?? "").trim(),
  };
  const b = sprawdzCentralke(u);
  if (b) return { blad: b };
  await zapiszUstawieniaModulu(KLUCZ_CENTRALKI, u, s.email, bezSekretu(u));
  revalidatePath("/panel/centralka");
  revalidatePath("/panel/moduly");
  revalidatePath("/polityka-prywatnosci");
  return { ok: u.nagrywanie ? "Zapisano. Nagrywanie włączone – polityka prywatności pokazuje zasady nagrywania." : "Zapisano." };
}

/** Nowy sekret podpisu webhooka operatora: pokazywany raz, w bazie zaszyfrowany. */
export async function nowySekretWebhooka(_: StanAkcji): Promise<StanAkcji> {
  const s = await nadzor();
  const obecne = await wczytajCentralke(db());
  const jawny = losowySekret();
  const u = { ...obecne, sekretWebhooka: zaszyfruj(jawny) };
  await zapiszUstawieniaModulu(KLUCZ_CENTRALKI, u, s.email, { ...bezSekretu(u), zdarzenie: "nowy sekret webhooka" });
  revalidatePath("/panel/centralka");
  return { ok: `Nowy sekret (pokazujemy tylko raz – przekaż go operatorowi): ${jawny}` };
}

// ───────── Połączenia pomostowe ─────────

const liczbaLubNull = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t === "" ? null : Number(t);
};

export async function zapiszPomostoweAkcja(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await zapiszPomostowe({
    wlaczony: f.get("wlaczony") === "on",
    terminGodz: Number(f.get("terminGodz")),
    minProb: Number(f.get("minProb")),
    odstepProbMin: Number(f.get("odstepProbMin")),
    maksPrzekazan: Number(f.get("maksPrzekazan")),
    trybRozliczeniaLeada: String(f.get("trybRozliczeniaLeada") ?? ""),
    minSekundRozmowy: liczbaLubNull(f.get("minSekundRozmowy")),
    okresNagranDni: liczbaLubNull(f.get("okresNagranDni")),
    dniDoAnkiety: liczbaLubNull(f.get("dniDoAnkiety")),
    progOstrzezenia: Number(f.get("progOstrzezenia")),
    progBlokady: liczbaLubNull(f.get("progBlokady")),
  }, s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/centralka");
  return { ok: "Zapisano ustawienia połączeń pomostowych." };
}

export async function sprzecznoscAkcja(polaczenieId: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await oznaczSprzecznosc({ polaczenieId, opis: String(f.get("opis") ?? "").slice(0, 2000), kto: s.email });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/centralka");
  return { ok: w.skutek === "blokada" ? `Zapisano (${w.liczba}. sprzeczność) – przydziały firmy zablokowane, firma dostała e-mail.` : w.skutek === "ostrzezenie" ? `Zapisano (${w.liczba}. sprzeczność) – firma dostała ostrzeżenie.` : "Zapisano." };
}

export async function zdejmijBlokadeAkcja(instalatorId: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await zdejmijBlokade({ instalatorId, kto: s.email, uzasadnienie: String(f.get("uzasadnienie") ?? "").slice(0, 500) });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/centralka");
  return { ok: "Blokada zdjęta." };
}

export async function rozpatrzPotwierdzenieAkcja(id: string, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const w = await rozpatrzPotwierdzenie({ id, kto: s.email, uzasadnienie: String(f.get("uzasadnienie") ?? "").slice(0, 2000) });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/centralka");
  revalidatePath("/panel/zapytania");
  return { ok: "Zgłoszenie rozpatrzone." };
}
