import "server-only";
import { aktualneTresci } from "@/lib/zgody/serwer";
import { db } from "@/lib/db";
import { wczytajModul } from "@/lib/moduly/serwer";
import { naGrosze } from "@/lib/portfel/ustawienia";
import type { Wynik } from "@/lib/zapytania/przejscia";
import { trybDemo } from "@/lib/portfel/tryb";
import { atrapaPartnera, modulWidoczny, NIE_PRZEKAZANO_ATRAPA, partnerFinansowy, sprawdzKwote, type PartnerFinansowy } from "./reguly";

export const ZGODA_FINANSOWANIE = "przekazanie_partnerowi_finansowemu";

export { partnerFinansowy };

/**
 * Wniosek o finansowanie ze strefy klienta. Dane trafiają do partnera WYŁĄCZNIE po osobnej, domyślnie
 * niezaznaczonej zgodzie (zapis w logu zgód: wersja, data, IP, formularz).
 */
export async function zlozWniosekFinansowania(zapytanieId: string, d: { kwota: string; okres: string; zgoda: boolean; /** Wersja treści zgody pokazana klientowi (wersjeDoLogu). */ wersjaZgody?: number }, ip: string | null, partner = partnerFinansowy()): Promise<Wynik> {
  const u = await wczytajModul("finansowanie");
  const atrapa = partner.nazwa === atrapaPartnera.nazwa;
  if (!modulWidoczny(u, { atrapa, demo: trybDemo() })) return { ok: false, blad: "Finansowanie jest teraz niedostępne." };
  if (!d.zgoda) return { ok: false, blad: "Bez zgody na przekazanie danych partnerowi finansowemu nie możemy wysłać wniosku." };
  const kwota = naGrosze(d.kwota);
  const okres = Number(d.okres);
  if (kwota == null || Number.isNaN(kwota)) return { ok: false, blad: "Podaj kwotę." };
  const b = sprawdzKwote(kwota, okres, u);
  if (b) return { ok: false, blad: b };
  const z0 = await db().zapytanie.findUnique({ where: { id: zapytanieId } });
  if (!z0 || z0.zanonimizowano) return { ok: false, blad: "Nie znaleziono zapytania." };
  if (atrapa) {
    // Tryb demo z atrapą: nic nie przekazujemy, nie zapisujemy wniosku jako przekazanego.
    await db().logAudytu.create({ data: { akcja: "finansowanie.wniosek.atrapa", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient", kwotaGrosze: kwota, okresMies: okres, przekazano: false } } });
    return { ok: false, blad: NIE_PRZEKAZANO_ATRAPA };
  }
  const ostatni = await db().wniosekFinansowania.count({ where: { zapytanieId, utworzono: { gte: new Date(Date.now() - 86_400_000) } } });
  if (ostatni >= 3) return { ok: false, blad: "Wysłano już wnioski – poczekaj na kontakt partnera." };
  await db().zgoda.create({ data: { zapytanieId, rodzaj: ZGODA_FINANSOWANIE, wersjaTresci: d.wersjaZgody ?? (await aktualneTresci([ZGODA_FINANSOWANIE]))[ZGODA_FINANSOWANIE]?.wersja ?? 1, udzielona: true, ip, formularz: "strefa-klienta" } });
  let odp: Awaited<ReturnType<PartnerFinansowy["przekaz"]>>;
  try {
    odp = await partner.przekaz({ numerZapytania: z0.numer, imie: z0.imie, telefon: z0.telefon, email: z0.email, kwotaGrosze: kwota, okresMies: okres });
  } catch (e) {
    odp = { ok: false, idPartnera: null, odpowiedz: e instanceof Error ? e.message.slice(0, 300) : "błąd partnera" };
  }
  await db().$transaction([
    db().wniosekFinansowania.create({ data: { zapytanieId, partner: u.partner || partner.nazwa, kwotaGrosze: kwota, okresMies: okres, status: odp.ok ? "PRZEKAZANY" : "BLAD", idPartnera: odp.idPartnera, odpowiedz: odp.odpowiedz } }),
    db().logAudytu.create({ data: { akcja: "finansowanie.wniosek", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient", partner: u.partner, adapter: partner.nazwa, kwotaGrosze: kwota, okresMies: okres, ok: odp.ok } } }),
  ]);
  return odp.ok ? { ok: true } : { ok: false, blad: "Nie udało się przekazać wniosku partnerowi. Spróbuj później." };
}
