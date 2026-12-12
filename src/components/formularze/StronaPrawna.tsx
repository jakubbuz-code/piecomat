import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { marka } from "@/config/marka";

export interface SekcjaPrawna { naglowek: string; opis: string }

export function StronaPrawna({ tytul, sekcje }: { tytul: string; sekcje: SekcjaPrawna[] }) {
  return (
    <>
      <NaglowekStrony nadtytul="Dokumenty" tytul={tytul} />
      <Kontener className="max-w-3xl pb-10">
        <Uwaga rodzaj="ostrzezenie">Szkielet dokumentu. Treść do uzupełnienia przez prawnika, do czasu publikacji nie jest wiążąca.</Uwaga>
        <ol className="mt-8 space-y-6">
          {sekcje.map((s, i) => (
            <li key={s.naglowek} className="karta p-6">
              <h2 className="text-lg">{i + 1}. {s.naglowek}</h2>
              <p className="mt-2 text-pomocniczy">{s.opis}</p>
              <p className="mt-3 text-sm font-semibold text-weryfikacja-tekst">Treść do uzupełnienia przez prawnika.</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm text-pomocniczy">{marka.zastrzezenie}</p>
      </Kontener>
    </>
  );
}
