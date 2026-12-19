import { NAZWA_CIASTKA_ZGOD, ciasteczkoZNaglowka, moznaMierzyc } from "@/lib/zgodyCookies";
import { adapterAnalityki, dostawcaAnalityki, zglos, type AdapterAnalityki, type ZdarzenieAnalityki } from "./analityka";

/** Strona przeglądarki: dostawcę pobieramy z serwera raz, i tylko po zgodzie statystycznej. */
let adapter: Promise<AdapterAnalityki> | null = null;

const zgoda = () => ciasteczkoZNaglowka(document.cookie, NAZWA_CIASTKA_ZGOD);

function pobierzAdapter(): Promise<AdapterAnalityki> {
  adapter ??= fetch("/api/analityka", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { dostawca: "brak" }))
    .then((d: { dostawca?: string }) => adapterAnalityki(dostawcaAnalityki(d.dostawca), window as unknown as { pcmAnalityka?: ZdarzenieAnalityki[] }))
    .catch(() => adapterAnalityki("brak"));
  return adapter;
}

/** Zgłoszenie zdarzenia analityki. Bez zgody statystycznej nic nie jest pobierane ani wysyłane. */
export function zglosZdarzenieAnalityki(z: ZdarzenieAnalityki) {
  if (typeof window === "undefined" || !moznaMierzyc(zgoda())) return;
  void pobierzAdapter().then((a) => zglos(z, { ciasteczkoZgod: zgoda(), adapter: a }));
}
