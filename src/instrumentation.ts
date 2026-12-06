import type { Instrumentation } from "next";

/**
 * Błędy serwera → log JSON (stdout) z identyfikatorem żądania i wpis w BladSerwera (podgląd w /panel/system).
 * Bez danych osobowych: zapisujemy wzorzec trasy (np. /app/strefa-klienta/[token]), nie adres z wartościami.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  // Warunek w tej postaci pozwala bundlerowi pominąć import (Prisma, pg) w wersji edge.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { zapiszBladSerwera } = await import("@/lib/system/serwer");
    await zapiszBladSerwera(err, { naglowki: request.headers, sciezka: request.path, metoda: request.method, wzorzecTrasy: `${context.routePath} (${context.routeType})` });
  }
};
