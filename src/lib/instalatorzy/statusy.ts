import type { StatusKontaInstalatora } from "@/generated/prisma/enums";

export const ETYKIETY_KONTA: Record<StatusKontaInstalatora, string> = {
  ZGLOSZONY: "Zgłoszony – do weryfikacji",
  AKTYWNY: "Aktywny",
  ODRZUCONY: "Odrzucony",
  ZAWIESZONY: "Zawieszony",
};

const DOZWOLONE: Record<StatusKontaInstalatora, StatusKontaInstalatora[]> = {
  ZGLOSZONY: ["AKTYWNY", "ODRZUCONY"],
  AKTYWNY: ["ZAWIESZONY"],
  ZAWIESZONY: ["AKTYWNY"],
  ODRZUCONY: ["ZGLOSZONY"], // ponowne rozpatrzenie
};

export type WynikZmiany = { ok: true } | { ok: false; blad: string };

/** Zmiana statusu konta przez nadzór. Aktywacja wymaga ręcznego sprawdzenia NIP; odrzucenie i zawieszenie – powodu. */
export function zmianaStatusuKonta(
  obecny: StatusKontaInstalatora, nowy: StatusKontaInstalatora, o: { nipSprawdzony: boolean; powod?: string | null },
): WynikZmiany {
  if (!DOZWOLONE[obecny].includes(nowy)) return { ok: false, blad: `Nie można zmienić statusu z „${ETYKIETY_KONTA[obecny]}” na „${ETYKIETY_KONTA[nowy]}”.` };
  if (nowy === "AKTYWNY" && !o.nipSprawdzony) return { ok: false, blad: "Przed aktywacją oznacz NIP jako sprawdzony w rejestrze (biała lista VAT / CEIDG / KRS)." };
  if ((nowy === "ODRZUCONY" || nowy === "ZAWIESZONY") && (o.powod ?? "").trim().length < 5) return { ok: false, blad: "Podaj powód (min. 5 znaków)." };
  return { ok: true };
}

/** Firma przyjmuje zapytania tylko jako aktywna. */
export const przyjmujeZapytania = (s: StatusKontaInstalatora) => s === "AKTYWNY";
