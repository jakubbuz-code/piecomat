"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { wymagajRoli } from "@/lib/sesja";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { numerPosredniczacy, obsluzZdarzenie, zadzwon } from "@/lib/centralka/baza";
import { operatorVoip } from "@/lib/centralka/operator";
import { STATUSY_PRACY } from "@/lib/zapytania/przejscia";
import { cenaPrzyjecia, weryfikujKonfiguracje, zglosNiepoprawne, zmienStatus, type ZmianyBomFormularza } from "@/lib/zapytania/obsluga";
import { ocenPlik } from "@/lib/pliki/serwer";
import { oznaczSpotkanie, oznaczStracony } from "@/lib/centralka/pomostoweBaza";
import { NAGRANIE_ATRAPY } from "@/lib/centralka/operator";
import { czasWarszawy } from "@/lib/strefaCzasowa";

export type Stan = { ok?: string; blad?: string } | undefined;

const DOZWOLONE = ["PRZYJETE", "ODRZUCONE", ...STATUSY_PRACY] as const;

async function instalator() {
  const s = await wymagajRoli("instalator");
  if (!s.instalatorId || !bazaDostepna()) throw new Error("Brak powiązanej firmy albo bazy danych.");
  return s as typeof s & { instalatorId: string };
}

export async function akcjaStatus(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const status = String(f.get("status") ?? "");
  if (!(DOZWOLONE as readonly string[]).includes(status)) return { blad: "Wybierz status." };
  const powod = String(f.get("powod") ?? "").trim() || undefined;
  // AUD-034: płatne przyjęcie wymaga świadomego potwierdzenia kwoty pobieranej z portfela.
  if (status === "PRZYJETE" && (await cenaPrzyjecia(s.instalatorId)) != null && f.get("potwierdzOplate") !== "tak") {
    return { blad: "Potwierdź pobranie opłaty z portfela, aby przyjąć zapytanie." };
  }
  const w = await zmienStatus(s.instalatorId, numer, status as (typeof DOZWOLONE)[number], s.email, powod);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/instalator");
  // Odrzucone zapytanie przestaje być przypisane do firmy, więc wracamy do skrzynki.
  if (status === "ODRZUCONE") redirect(`/instalator?odrzucono=${encodeURIComponent(numer)}`);
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Zapisano status." };
}

export async function akcjaZglos(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const w = await zglosNiepoprawne(s.instalatorId, numer, String(f.get("powod") ?? ""), String(f.get("opis") ?? ""), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Zgłoszenie wysłane. Nadzór je rozpatrzy, a decyzję zobaczysz przy zapytaniu." };
}

const DECYZJE = ["ZATWIERDZONA", "POPRAWIONA", "OGLEDZINY"] as const;

/** Liczba z pola (przecinek albo kropka); puste = null, błędna = NaN. */
const liczbaPola = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim().replace(",", ".");
  if (t === "") return null;
  return /^\d+(\.\d{1,3})?$/.test(t) ? Number(t) : NaN;
};

export async function akcjaKonfiguracja(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const d = String(f.get("decyzja") ?? "");
  if (!(DECYZJE as readonly string[]).includes(d)) return { blad: "Wybierz decyzję." };
  let zmianyBom: ZmianyBomFormularza | undefined;
  const n = Math.min(Number(f.get("pozycji") ?? 0) || 0, 200);
  if (n > 0) {
    const z = await db().zapytanie.findUnique({ where: { numer }, select: { bom: true } });
    const stare = Array.isArray(z?.bom) ? z.bom : [];
    if (stare.length !== n) return { blad: "Zestaw zmienił się w międzyczasie – odśwież stronę." };
    const ilosci: (number | null)[] = [];
    for (let i = 0; i < n; i++) {
      const v = liczbaPola(f.get(`ilosc-${i}`));
      if (Number.isNaN(v)) return { blad: `Pozycja ${i + 1}: niepoprawna ilość.` };
      const stara = (stare[i] as { ilosc?: number } | null)?.ilosc;
      ilosci.push(v == null || v === stara ? null : v);
    }
    const slug = String(f.get("dodajSlug") ?? "").trim();
    const ilosc = liczbaPola(f.get("dodajIlosc"));
    const rodzaj = String(f.get("dodajRodzaj") ?? "osprzet");
    if (slug && (ilosc == null || Number.isNaN(ilosc) || ilosc <= 0)) return { blad: "Podaj ilość dodawanego produktu." };
    if (!["osprzet", "urzadzenie", "komin"].includes(rodzaj)) return { blad: "Wybierz rodzaj pozycji." };
    zmianyBom = { ilosci, dodaj: slug ? [{ slug, ilosc: ilosc!, rodzaj: rodzaj as "osprzet" | "urzadzenie" | "komin" }] : [] };
  }
  const w = await weryfikujKonfiguracje(s.instalatorId, numer, d as (typeof DECYZJE)[number], String(f.get("uwagi") ?? "").slice(0, 2000), s.email, zmianyBom);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Zapisano weryfikację konfiguracji." };
}

export async function akcjaOcenPlik(numer: string, plikId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const st = String(f.get("status") ?? "");
  if (st !== "ZIELONY" && st !== "CZERWONY") return { blad: "Wybierz ocenę." };
  const w = await ocenPlik(plikId, st, s, String(f.get("notatka") ?? "") || null);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: st === "ZIELONY" ? "Plik sprawdzony." : "Plik odrzucony." };
}

// ───────── Centralka (15j) ─────────

export async function akcjaZadzwon(numer: string, _: Stan): Promise<Stan> {
  const s = await instalator();
  const w = await zadzwon(db(), { instalatorId: s.instalatorId, numer, kto: s.email, operator: operatorVoip() });
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: operatorVoip().atrapa
    ? "Połączenie zlecone (atrapa operatora – nikt nie zadzwoni). Wynik możesz zasymulować poniżej."
    : "Centralka dzwoni na numer firmy. Po odebraniu połączy Cię z klientem." };
}

export async function akcjaNumerPosredniczacy(numer: string, _: Stan): Promise<Stan> {
  const s = await instalator();
  const w = await numerPosredniczacy(db(), { instalatorId: s.instalatorId, numer, kto: s.email, operator: operatorVoip() });
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Numer pośredniczący przypisany do zapytania." };
}

const symulacja = z.object({
  wynik: z.enum(["odebrane", "nieodebrane", "zajete"]),
  czas: z.coerce.number().int().min(1).max(86_400).optional(),
});

/** Tylko atrapa operatora: symulacja zdarzeń, które w produkcji przyjdą webhookiem od operatora. */
export async function akcjaSymulujPolaczenie(numer: string, polaczenieId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const operator = operatorVoip();
  if (!operator.atrapa) return { blad: "Symulacja dostępna tylko dla atrapy operatora." };
  const d = symulacja.safeParse({ wynik: f.get("wynik"), czas: f.get("czas") || undefined });
  if (!d.success) return { blad: "Wybierz wynik; czas rozmowy w sekundach (1–86400)." };
  const pol = await db().polaczenieTelefoniczne.findUnique({ where: { id: polaczenieId }, include: { zapytanie: { select: { numer: true } } } });
  if (!pol || pol.instalatorId !== s.instalatorId || pol.zapytanie.numer !== numer) return { blad: "Nie znaleziono połączenia." };
  const teraz = new Date();
  // Rozmowa nagrywana: atrapa „nagrywa” (znacznik bez pliku – odsłuch w panelu to cisza oznaczona „demo”).
  const nagranie = pol.nagrywane ? { nagranieUrl: `${NAGRANIE_ATRAPY}${pol.zewnetrzneId}` } : {};
  const zd = d.data.wynik === "odebrane"
    ? [{ status: "ODEBRANE" as const, kiedy: teraz }, { status: "ZAKONCZONE" as const, kiedy: new Date(teraz.getTime() + (d.data.czas ?? 60) * 1000), czasSekund: d.data.czas ?? 60, ...nagranie }]
    : [{ status: d.data.wynik === "zajete" ? "ZAJETE" as const : "NIEODEBRANE" as const, kiedy: teraz }];
  for (const e of zd) await obsluzZdarzenie(db(), { idPolaczenia: pol.zewnetrzneId, ...e }, operator);
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Zapisano wynik symulacji." };
}

// ───────── Połączenia pomostowe: wynik kontaktu ─────────

export async function akcjaSpotkanie(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const termin = czasWarszawy(String(f.get("termin") ?? ""));
  if (!termin) return { blad: "Podaj datę i godzinę spotkania." };
  const w = await oznaczSpotkanie({ instalatorId: s.instalatorId, numer, termin, kto: s.email });
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  revalidatePath("/instalator");
  return { ok: "Spotkanie zapisane. Klient i Twoja firma dostali e-mail z danymi; dane klienta są widoczne powyżej." };
}

export async function akcjaStracony(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const w = await oznaczStracony({ instalatorId: s.instalatorId, numer, powod: String(f.get("powod") ?? ""), opis: String(f.get("opis") ?? "").slice(0, 1000), kto: s.email });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/instalator");
  redirect(`/instalator?stracony=${encodeURIComponent(numer)}`);
}
