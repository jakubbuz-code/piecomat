import type { StatusKontaInstalatora } from "@/generated/prisma/enums";

/**
 * Status konta firmy dla sesji instalatora. Sesja (JWT) żyje 8 h, więc przy każdym wymagajRoli sprawdzamy status
 * z bazy – z krótką pamięcią podręczną, żeby nie pytać bazy przy każdym renderze. Zmiana statusu przez nadzór
 * czyści wpis od razu (ten sam proces); w innych procesach zadziała najpóźniej po CZAS_PAMIECI_STATUSU_MS.
 */
export const CZAS_PAMIECI_STATUSU_MS = 15_000;

export function pamiecStatusowFirm(
  wczytaj: (instalatorId: string) => Promise<StatusKontaInstalatora | null>,
  o: { ttlMs?: number; zegar?: () => number } = {},
) {
  const ttl = o.ttlMs ?? CZAS_PAMIECI_STATUSU_MS;
  const zegar = o.zegar ?? Date.now;
  const mapa = new Map<string, { status: StatusKontaInstalatora | null; wazneDo: number }>();
  return {
    async status(instalatorId: string): Promise<StatusKontaInstalatora | null> {
      const w = mapa.get(instalatorId);
      if (w && w.wazneDo > zegar()) return w.status;
      const status = await wczytaj(instalatorId);
      if (mapa.size > 5000) mapa.clear();
      mapa.set(instalatorId, { status, wazneDo: zegar() + ttl });
      return status;
    },
    async aktywna(instalatorId: string): Promise<boolean> {
      return (await this.status(instalatorId)) === "AKTYWNY";
    },
    uniewaznij(instalatorId: string) {
      mapa.delete(instalatorId);
    },
  };
}
