/**
 * Polskie etykiety wartości technicznych zapisanych w bazie (slugi, klucze słowników).
 * Używane wszędzie tam, gdzie wartość trafia do człowieka: karty zapytań w panelach, e-maile, PDF.
 * Nieznana wartość → czytelna wersja klucza (bez podkreśleń), nigdy surowe „za_spotkanie”.
 */
import { kategoria } from "@/lib/demo/katalog";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { etykietyDomu } from "@/lib/parametry";
import { etykietaKlasy } from "@/lib/zestawy";
import { ETYKIETY_TRYBU } from "@/lib/centralka/pomostowe";
import { TERMINY, PORY } from "@/components/formularze/walidacjaZapytania";

const pusty = (v: unknown): v is null | undefined | "" => v == null || v === "";

/** Ostateczność: klucz → tekst („nie_wiem” → „nie wiem”, „kociol-xyz” → „kociol xyz”). */
export const czytelnyKlucz = (v: unknown, brak = "brak danych"): string =>
  pusty(v) ? brak : v === "nie_wiem" ? "nie wiem" : String(v).replaceAll("_", " ");

export const etykietaKategorii = (slug: string | null | undefined, brak = "brak danych"): string =>
  pusty(slug) ? brak : kategoria(slug)?.nazwa ?? czytelnyKlucz(slug);

export const etykietaRokuBudowy = (k: string | null | undefined): string =>
  pusty(k) ? "brak danych" : przedzialyRokuBudowy.find((p) => p.klucz === k)?.etykieta ?? czytelnyKlucz(k);

export const etykietaTerminu = (k: string | null | undefined): string =>
  pusty(k) ? "brak danych" : TERMINY.find((t) => t.w === k)?.e ?? czytelnyKlucz(k);

export const etykietaPoryKontaktu = (k: string | null | undefined): string =>
  pusty(k) ? "brak danych" : PORY.find((t) => t.w === k)?.e ?? czytelnyKlucz(k);

export const etykietaWersji = (k: string | null | undefined, brak = "brak"): string =>
  pusty(k) ? brak : (etykietaKlasy as Record<string, string>)[k] ?? czytelnyKlucz(k);

export const etykietaTrybuRozliczenia = (k: string | null | undefined): string =>
  pusty(k) ? "brak danych" : (ETYKIETY_TRYBU as Record<string, string>)[k] ?? czytelnyKlucz(k);

const zSlownika = (s: Record<string, string>) => (k: string | null | undefined) => (pusty(k) ? "brak danych" : s[k] ?? czytelnyKlucz(k));
export const etykietaOcieplenia = zSlownika(etykietyDomu.ocieplenie);
export const etykietaOgrzewania = zSlownika(etykietyDomu.ogrzewanie);
export const etykietaKomina = zSlownika(etykietyDomu.komin);

/** Paliwo obecnego ogrzewania (te same nazwy co w kreatorze doboru). */
export const etykietaPaliwa = zSlownika({ wegiel: "węgiel / ekogroszek", drewno: "drewno", pellet: "pellet", gaz: "gaz", olej: "olej opałowy", prad: "prąd" });
