import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { atrybutyKategorii, kategorie, produktyKategorii } from "@/lib/demo/katalog";

export default function Kategorie() {
  const unikalne = new Map<string, { klucz: string; etykieta: string; jednostka?: string; kierunek?: string; uzycie: string[] }>();
  for (const [kat, lista] of Object.entries(atrybutyKategorii)) {
    for (const a of lista) {
      const e = unikalne.get(a.klucz) ?? { ...a, uzycie: [] };
      e.uzycie.push(kat);
      unikalne.set(a.klucz, e);
    }
  }
  return (
    <>
      <TytulPanelu tytul="Kategorie i atrybuty" opis="Poziom A = pełny dobór i wycena, poziom B = ankieta i wycena po kontakcie." akcje={<Demo />} />
      <KomunikatDemo>W wersji pokazowej zmiany nie są zapisywane. Przełącznik poziomu jest tylko poglądowy.</KomunikatDemo>
      <div className="mt-4">
        <Tabela naglowki={["Kategoria", "Grupa", "Poziom", "Sprzedaż bez montażu", "Atrybuty", "Produkty"]}>
          {kategorie.map((k) => (
            <tr key={k.slug}>
              <td className="px-4 py-3 font-semibold">{k.nazwa}<span className="block text-xs font-normal text-pomocniczy">{k.opisKrotki}</span></td>
              <td className="px-4 py-3">{k.grupa}</td>
              <td className="px-4 py-3">
                <label className="sr-only" htmlFor={`poz-${k.slug}`}>Poziom {k.nazwa}</label>
                <select id={`poz-${k.slug}`} className="pole min-h-10 w-24" defaultValue={k.poziom}><option>A</option><option>B</option></select>
              </td>
              <td className="px-4 py-3"><Odznaka rodzaj={k.sprzedazBezMontazu ? "partner" : "neutralna"}>{k.sprzedazBezMontazu ? "tak" : "nie"}</Odznaka></td>
              <td className="px-4 py-3">{(atrybutyKategorii[k.slug] ?? []).length}</td>
              <td className="px-4 py-3">{produktyKategorii(k.slug).length}</td>
            </tr>
          ))}
        </Tabela>
      </div>
      <Sekcja tytul="Definicje atrybutów">
        <Tabela naglowki={["Klucz", "Etykieta", "Jednostka", "Kierunek oceny", "Kategorie"]}>
          {[...unikalne.values()].map((a) => (
            <tr key={a.klucz}>
              <td className="px-4 py-3 font-mono text-xs">{a.klucz}</td>
              <td className="px-4 py-3">{a.etykieta}</td>
              <td className="px-4 py-3">{a.jednostka ?? "—"}</td>
              <td className="px-4 py-3">{a.kierunek === "wiecej_lepiej" ? "więcej = lepiej" : a.kierunek === "mniej_lepiej" ? "mniej = lepiej" : "—"}</td>
              <td className="px-4 py-3">{a.uzycie.length}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
