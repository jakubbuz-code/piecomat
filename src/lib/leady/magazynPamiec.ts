import type { Dostarczenie, Magazyn, ZapisaneZapytanie } from "@/lib/leady/typy";

/** Magazyn w pamięci – do testów i trybu bez bazy. */
export function magazynWPamieci(): Magazyn & { zapytania: ZapisaneZapytanie[]; dostarczenia: Dostarczenie[] } {
  const zapytania: ZapisaneZapytanie[] = [];
  const dostarczenia: Dostarczenie[] = [];
  let licznik = 0;
  return {
    zapytania,
    dostarczenia,
    async znajdzDuplikat(telefon, od) {
      return zapytania.find((z) => z.telefon === telefon && z.utworzono >= od) ?? null;
    },
    async nastepnyNumer(rok) {
      licznik += 1;
      return `PCM-${rok}-${String(licznik).padStart(5, "0")}`;
    },
    async utworzZapytanie(z) {
      const zap: ZapisaneZapytanie = { ...z, id: `z${zapytania.length + 1}`, utworzono: new Date() };
      zapytania.push(zap);
      return zap;
    },
    async pobierzZapytanie(id) {
      return zapytania.find((z) => z.id === id) ?? null;
    },
    async ustawStatus(id, status) {
      const z = zapytania.find((x) => x.id === id);
      if (z) z.status = status;
    },
    async utworzDostarczenie(d) {
      if (dostarczenia.some((x) => x.kluczIdempotencji === d.kluczIdempotencji)) throw new Error("Duplikat klucza idempotencji");
      const n: Dostarczenie = { ...d, id: `d${dostarczenia.length + 1}`, status: "W_KOLEJCE", proby: 0, odpowiedz: null, czasMs: null, nastepnaProba: null };
      dostarczenia.push(n);
      return n;
    },
    async zaktualizujDostarczenie(id, zmiany) {
      const d = dostarczenia.find((x) => x.id === id)!;
      Object.assign(d, zmiany);
      return d;
    },
    async doWyslania(teraz, limit) {
      return dostarczenia.filter((d) => d.status === "PONAWIANE" && d.nastepnaProba && d.nastepnaProba <= teraz).slice(0, limit);
    },
  };
}
