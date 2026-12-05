import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { atrybutyKategorii, kategorie, produktyKategorii } from "@/lib/demo/katalog";
import { bazaDostepna, db } from "@/lib/db";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { dodajAtrybut, dodajKategorie, zapiszKategorie } from "./akcje";

function KategorieDemo() {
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

export const dynamic = "force-dynamic";

export default async function Kategorie() {
  if (!bazaDostepna()) return <KategorieDemo />;
  const lista = await db().kategoria.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }], include: { atrybuty: { orderBy: { id: "asc" } }, _count: { select: { produkty: true } } } });
  return (
    <>
      <TytulPanelu tytul="Kategorie i atrybuty" opis="Poziom A = pełny dobór i wycena, poziom B = ankieta i wycena po kontakcie. Zmiana działa od razu, bez zmiany kodu." />
      <div className="mt-4">
        <Tabela naglowki={["Kategoria", "Poziom i sprzedaż bez montażu", "Atrybuty", "Produkty"]}>
          {lista.map((k) => (
            <tr key={k.id} className="align-top">
              <td className="px-4 py-3 font-semibold">{k.nazwa}<span className="block font-mono text-xs font-normal text-pomocniczy">{k.slug}</span></td>
              <td className="px-4 py-3">
                <FormularzAkcji akcja={zapiszKategorie.bind(null, k.slug)} przycisk="Zapisz" drugi className="flex flex-wrap items-center gap-3">
                  <label className="sr-only" htmlFor={`poz-${k.slug}`}>Poziom {k.nazwa}</label>
                  <select id={`poz-${k.slug}`} name="poziom" className="pole min-h-10 w-24" defaultValue={k.poziom}><option>A</option><option>B</option></select>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="bezMontazu" value="tak" defaultChecked={k.sprzedazBezMontazu} className="h-5 w-5" /> bez montażu dozwolone</label>
                </FormularzAkcji>
              </td>
              <td className="px-4 py-3">
                {k.atrybuty.length === 0 ? <span className="text-pomocniczy">brak</span> : <ul className="space-y-0.5 text-xs">{k.atrybuty.map((a) => <li key={a.id}><span className="font-mono">{a.klucz}</span> – {a.etykieta}{a.jednostka ? ` [${a.jednostka}]` : ""}</li>)}</ul>}
                <details className="mt-2"><summary className="link cursor-pointer text-sm">Dodaj atrybut</summary>
                  <FormularzAkcji akcja={dodajAtrybut.bind(null, k.slug)} przycisk="Dodaj atrybut" drugi className="mt-2 grid gap-2">
                    <input name="klucz" className="pole" placeholder="klucz (np. scop35)" aria-label="Klucz" required />
                    <input name="etykieta" className="pole" placeholder="etykieta" aria-label="Etykieta" required />
                    <input name="jednostka" className="pole" placeholder="jednostka (opcjonalnie)" aria-label="Jednostka" />
                    <select name="typ" className="pole" aria-label="Typ"><option value="liczba">liczba</option><option value="tekst">tekst</option><option value="tak_nie">tak / nie</option><option value="lista">lista</option></select>
                    <select name="kierunek" className="pole" aria-label="Kierunek oceny"><option value="">bez kierunku</option><option value="wiecej_lepiej">więcej = lepiej</option><option value="mniej_lepiej">mniej = lepiej</option></select>
                  </FormularzAkcji>
                </details>
              </td>
              <td className="px-4 py-3">{k._count.produkty}</td>
            </tr>
          ))}
        </Tabela>
      </div>
      <Sekcja tytul="Dodaj kategorię" opis="Nowa kategoria startuje na poziomie B (ankieta i wycena po kontakcie).">
        <FormularzAkcji akcja={dodajKategorie} przycisk="Dodaj kategorię" className="karta flex flex-wrap items-end gap-3 p-5">
          <div className="grow"><label className="etykieta" htmlFor="nazwa">Nazwa</label><input id="nazwa" name="nazwa" className="pole" required maxLength={80} /></div>
        </FormularzAkcji>
      </Sekcja>
    </>
  );
}
