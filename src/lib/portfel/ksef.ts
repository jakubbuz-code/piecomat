import { createHash } from "node:crypto";
import { dataPolska, type DaneFakturyKsef } from "./faktury";
import { poprawnyNip } from "./ustawienia";

/**
 * Adapter KSeF (15i). Sposób integracji (bezpośrednio API KSeF czy przez program do fakturowania) – do decyzji.
 * Na tym etapie wyłącznie ATRAPA: żadnych połączeń z prawdziwym KSeF (ani testowym, ani produkcyjnym).
 */
export type StatusKsef =
  | { status: "PRZETWARZANIE" }
  | { status: "PRZYJETA"; numerKsef: string }
  | { status: "ODRZUCONA"; komunikat: string };

export interface AdapterKsef {
  srodowisko: "atrapa" | "test" | "produkcja";
  /** Wysyłka faktury; zwraca numer referencyjny sesji/dokumentu. */
  wyslij(f: DaneFakturyKsef): Promise<{ numerReferencyjny: string }>;
  /** Status przetwarzania dokumentu o danym numerze referencyjnym. */
  status(numerReferencyjny: string, f: DaneFakturyKsef): Promise<StatusKsef>;
}

const skrot = (s: string, n: number) => createHash("sha256").update(s).digest("hex").slice(0, n).toUpperCase();

/** Walidacja, którą atrapa „odrzuca” fakturę – pozwala przećwiczyć ścieżkę ODRZUCONA. */
export function bledyFaktury(f: DaneFakturyKsef): string[] {
  const b: string[] = [];
  if (!poprawnyNip(f.sprzedawca.nip)) b.push("niepoprawny NIP sprzedawcy");
  if (!poprawnyNip(f.nabywca.nip)) b.push("niepoprawny NIP nabywcy");
  if (!f.pozycje.length) b.push("brak pozycji");
  if (f.kwoty.nettoGrosze + f.kwoty.vatGrosze !== f.kwoty.bruttoGrosze) b.push("niespójne kwoty");
  return b;
}

/**
 * Atrapa KSeF: deterministyczna (ten sam numer faktury → ten sam numer referencyjny i numer KSeF).
 * Numer KSeF atrapy jest oznaczony słowem ATRAPA i nie jest prawdziwym numerem KSeF.
 */
export const atrapaKsef: AdapterKsef = {
  srodowisko: "atrapa",
  async wyslij(f) {
    return { numerReferencyjny: `ATRAPA-REF-${skrot(`ref:${f.numer}:${f.sprzedawca.nip}`, 16)}` };
  },
  async status(ref, f) {
    const bledy = bledyFaktury(f);
    if (bledy.length) return { status: "ODRZUCONA", komunikat: `Atrapa KSeF odrzuciła fakturę: ${bledy.join(", ")}.` };
    const d = dataPolska(f.dataWystawienia).iso.replace(/-/g, ""); // data w strefie Europe/Warsaw, nie UTC
    return { status: "PRZYJETA", numerKsef: `${f.sprzedawca.nip.replace(/\D/g, "")}-${d}-ATRAPA-${skrot(ref, 12)}` };
  },
};

export function adapterKsef(): AdapterKsef {
  // Prawdziwy adapter (środowisko testowe KSeF) – po decyzji o sposobie integracji. Do tego czasu zawsze atrapa.
  return atrapaKsef;
}
