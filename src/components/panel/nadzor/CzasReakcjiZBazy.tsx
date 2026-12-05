import { bazaDostepna, db } from "@/lib/db";
import { Tabela } from "@/components/panel/Powloka";
import { statystykiCzasuReakcji } from "@/lib/czasReakcji/statystyki";

/** Raport 15a: czas reakcji i skuteczność instalatorów (dane z bazy, ostatnie 90 dni). */
const dni90Temu = () => new Date(Date.now() - 90 * 86400_000);

export async function CzasReakcjiZBazy() {
  if (!bazaDostepna()) return null;
  const od = dni90Temu();
  const [lista, firmy] = await Promise.all([
    db().przydzialZapytania.findMany({ where: { przydzielono: { gte: od } }, select: { instalatorId: true, przydzielono: true, zakonczono: true, wynik: true } }),
    db().instalator.findMany({ select: { id: true, nazwa: true } }),
  ]);
  const nazwa = (id: string) => firmy.find((f) => f.id === id)?.nazwa ?? id;
  const st = statystykiCzasuReakcji(lista);
  return (
    <section className="mt-8">
      <h2 className="text-xl">Czas reakcji instalatorów (z bazy, 90 dni)</h2>
      <p className="mb-3 text-sm text-pomocniczy">Mediana czasu od przydziału do przyjęcia. Skuteczność: przyjęte wśród zakończonych przydziałów.</p>
      <Tabela naglowki={["Instalator", "Przydziały", "Przyjęte", "Odrzucone", "Wygasłe", "Mediana przyjęcia", "Skuteczność"]}>
        {st.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-pomocniczy">Brak przydziałów w tym okresie.</td></tr>}
        {st.map((s) => (
          <tr key={s.instalatorId}>
            <td className="px-4 py-3 font-semibold">{nazwa(s.instalatorId)}</td>
            <td className="px-4 py-3">{s.przydzielone}</td>
            <td className="px-4 py-3">{s.przyjete}</td>
            <td className="px-4 py-3">{s.odrzucone}</td>
            <td className="px-4 py-3">{s.wygasle}</td>
            <td className="px-4 py-3">{s.medianaMin == null ? "—" : s.medianaMin < 60 ? `${s.medianaMin} min` : `${Math.floor(s.medianaMin / 60)} h ${s.medianaMin % 60} min`}</td>
            <td className="px-4 py-3">{s.skutecznosc == null ? "—" : `${s.skutecznosc}%`}</td>
          </tr>
        ))}
      </Tabela>
    </section>
  );
}
