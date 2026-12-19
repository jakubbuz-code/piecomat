import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { ETYKIETY_STATUSU } from "@/lib/zapytania/przejscia";
import { Decyzja } from "./Decyzja";

export const dynamic = "force-dynamic";

const ETYKIETA = { OCZEKUJE: ["czeka na decyzję", "weryfikacja"], UZNANE: ["uznane", "ok"], ODRZUCONE: ["nieuznane", "blad"] } as const;

export default async function Zgloszenia({ searchParams }: { searchParams: Promise<{ widok?: string }> }) {
  await wymagajRoli("nadzor", "admin");
  const { widok } = await searchParams;
  const archiwum = widok === "rozpatrzone";
  const lista = bazaDostepna()
    ? await db().zgloszenieNiepoprawne.findMany({
        where: { status: archiwum ? { not: "OCZEKUJE" } : "OCZEKUJE" },
        orderBy: { utworzono: archiwum ? "desc" : "asc" }, take: 100,
        include: { zapytanie: true, instalator: true },
      })
    : [];
  // Ile zgłoszeń ma każdy instalator (wszystkie i uznane) – sygnał nadużyć zgłoszeń.
  const statystyki = bazaDostepna() ? await db().zgloszenieNiepoprawne.groupBy({ by: ["instalatorId", "status"], _count: true }) : [];
  const ile = (inst: string, st?: string) => statystyki.filter((x) => x.instalatorId === inst && (!st || x.status === st)).reduce((a, x) => a + x._count, 0);

  return (
    <>
      <TytulPanelu tytul="Zgłoszenia niepoprawnych zapytań" opis="Instalator zgłasza zapytanie (np. fałszywy numer), nadzór decyduje. Uznane zgłoszenie zwraca pobraną opłatę do portfela instalatora (gdy opłata była pobrana)." />
      <nav className="mb-6 flex gap-2">
        <a href="/panel/zgloszenia" aria-current={!archiwum ? "page" : undefined} className={`rounded-full border px-4 py-2 text-sm font-semibold ${!archiwum ? "border-granat bg-granat text-biel" : "border-popiol bg-white"}`}>Do rozpatrzenia</a>
        <a href="/panel/zgloszenia?widok=rozpatrzone" aria-current={archiwum ? "page" : undefined} className={`rounded-full border px-4 py-2 text-sm font-semibold ${archiwum ? "border-granat bg-granat text-biel" : "border-popiol bg-white"}`}>Rozpatrzone</a>
      </nav>
      {!bazaDostepna() && <p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p>}
      {bazaDostepna() && lista.length === 0 && <p className="karta p-6 text-center text-pomocniczy">{archiwum ? "Brak rozpatrzonych zgłoszeń." : "Brak zgłoszeń do rozpatrzenia."}</p>}
      <ul className="space-y-4">
        {lista.map((zg) => {
          const z = zg.zapytanie;
          const ryzyko = z.ryzyko as { punkty?: number; powody?: string[] } | null;
          return (
            <li key={zg.id} className="karta grid gap-5 p-5 lg:grid-cols-[1fr_360px] [&>*]:min-w-0">
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg">{z.numer}</h2>
                  <Odznaka rodzaj={ETYKIETA[zg.status][1]}>{ETYKIETA[zg.status][0]}</Odznaka>
                  <Odznaka>{ETYKIETY_STATUSU[z.status]}</Odznaka>
                </div>
                <p><span className="text-pomocniczy">Instalator:</span> <strong>{zg.instalator.nazwa}</strong> · zgłoszeń łącznie {ile(zg.instalatorId)}, uznanych {ile(zg.instalatorId, "UZNANE")}</p>
                <p><span className="text-pomocniczy">Zgłoszono:</span> {dataGodzina(zg.utworzono)} przez {zg.zglosil}</p>
                <p><span className="text-pomocniczy">Powód:</span> <strong>{zg.powod}</strong>{zg.opis ? ` – ${zg.opis}` : ""}</p>
                <p><span className="text-pomocniczy">Klient:</span> {z.imie}, tel. {z.telefon}, {z.kodPocztowy} · zapytanie z {dataGodzina(z.utworzono)}</p>
                <p><span className="text-pomocniczy">Ocena ryzyka przy zgłoszeniu:</span> {ryzyko ? `${ryzyko.punkty ?? 0} pkt${ryzyko.powody?.length ? ` (${ryzyko.powody.join(", ")})` : ""}` : "brak (zapytanie sprzed modułu)"}</p>
              </div>
              <div>
                {zg.status === "OCZEKUJE" ? <Decyzja id={zg.id} /> : (
                  <div className="space-y-1 text-sm">
                    <p>Rozpatrzył: {zg.rozpatrzyl} · {zg.rozpatrzono ? dataGodzina(zg.rozpatrzono) : ""}</p>
                    <p className="text-pomocniczy">{zg.uzasadnienie}</p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
