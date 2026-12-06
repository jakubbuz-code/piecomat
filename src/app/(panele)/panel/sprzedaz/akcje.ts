"use server";

import { revalidatePath } from "next/cache";
import { bazaDostepna } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { naGrosze } from "@/lib/portfel/ustawienia";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";
import { ETYKIETY_ZAMOWIENIA_KLIENTA, dataDostawy, type StatusZamowieniaKlienta } from "@/lib/sprzedaz/reguly";
import { dodajWersjeRegulaminu, rozpatrzWplateDoWyjasnienia, zamowWHurtowni, zapiszUstawieniaSprzedazy, zmienStatusPanel, zwrotPanel } from "@/lib/sprzedaz/serwer";

const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}

export async function akcjaStatus(id: string, na: StatusZamowieniaKlienta, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await nadzor();
  if (!(na in ETYKIETY_ZAMOWIENIA_KLIENTA)) return { blad: "Nieznany status." };
  let dostarczono: Date | undefined;
  if (na === "DOSTARCZONE") {
    const d = dataDostawy(t(f, "dostarczono"));
    if (!d.ok) return { blad: d.blad };
    dostarczono = d.data;
  }
  const w = await zmienStatusPanel(id, na, s, t(f, "uwaga").slice(0, 300), dostarczono);
  revalidatePath(`/panel/sprzedaz/${id}`);
  return w.ok ? { ok: `Status: ${ETYKIETY_ZAMOWIENIA_KLIENTA[na]}.` } : { blad: w.blad };
}

export async function akcjaZwrot(id: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await nadzor();
  const kwota = naGrosze(t(f, "kwota"));
  if (kwota == null || Number.isNaN(kwota) || kwota <= 0) return { blad: "Podaj kwotę zwrotu, np. 100 albo 99,50." };
  const w = await zwrotPanel(id, { kwotaGrosze: kwota, uzasadnienie: t(f, "uzasadnienie"), klucz: t(f, "klucz") }, s);
  revalidatePath(`/panel/sprzedaz/${id}`);
  return w.ok ? { ok: w.nowy ? "Zwrot zaksięgowany." : "Ten zwrot był już zaksięgowany." } : { blad: w.blad };
}

export async function akcjaHurtownia(id: string, _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await nadzor();
  const h = t(f, "hurtowniaId");
  if (!h) return { blad: "Wybierz hurtownię." };
  const w = await zamowWHurtowni(id, h, s);
  revalidatePath(`/panel/sprzedaz/${id}`);
  return w.ok ? { ok: w.komunikat } : { blad: w.blad };
}

export async function akcjaUstawienia(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await nadzor();
  const z = naGrosze(t(f, "zaliczka"));
  if (Number.isNaN(z) || (z != null && z <= 0)) return { blad: "Kwota zaliczki: dodatnia kwota albo puste pole (zaliczka niedostępna)." };
  await zapiszUstawieniaSprzedazy({ zaliczkaGrosze: z }, s);
  revalidatePath("/panel/sprzedaz/ustawienia");
  return { ok: z == null ? "Zapisano: zaliczka niedostępna." : "Zapisano kwotę zaliczki." };
}

export async function akcjaRegulamin(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await nadzor();
  const w = await dodajWersjeRegulaminu(t(f, "tresc"), t(f, "szkic") === "tak", s);
  revalidatePath("/panel/sprzedaz/ustawienia");
  return w.ok ? { ok: `Zapisano wersję ${w.wersja} regulaminu sprzedaży.` } : { blad: w.blad };
}

/** Wpłata do wyjaśnienia (wpłata dla anulowanej płatności): zwrócona albo wyjaśniona. */
export async function akcjaWplataDoWyjasnienia(f: FormData): Promise<void> {
  const s = await nadzor();
  const na = t(f, "na");
  if (na !== "ZWROCONA" && na !== "WYJASNIONA") return;
  await rozpatrzWplateDoWyjasnienia(t(f, "id"), na, s);
  revalidatePath("/panel/sprzedaz");
}
