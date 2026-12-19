import Link from "next/link";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzPrzepisow } from "@/components/panel/dotacje/Formularze";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { kategorie } from "@/lib/demo/katalog";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { etykietyPaliw, obecneWersje, pustaTresc, trescPusta, type WierszRegulyAntysmogowej } from "@/lib/antysmog/reguly";
import { dzienPL } from "@/lib/dotacje/reguly";
import { dataGodzina } from "@/lib/format";
import { zapiszReguleAntysmogowa } from "./akcje";

export const dynamic = "force-dynamic";

const dzien = (d: Date | null) => (d ? dzienPL(d) : "");
const nazwaKat = (slug: string) => kategorie.find((k) => k.slug === slug)?.nazwa ?? slug;
const region = (w: WierszRegulyAntysmogowej) => `${w.woj}${w.gmina ? ` – gmina ${w.gmina}` : " (całe województwo)"}`;

function stanDzis(w: WierszRegulyAntysmogowej, t: number) {
  if (w.obowiazujeOd && w.obowiazujeOd.getTime() > t) return <Odznaka rodzaj="neutralna">od {dzien(w.obowiazujeOd)}</Odznaka>;
  if (w.obowiazujeDo && w.obowiazujeDo.getTime() <= t) return <Odznaka rodzaj="neutralna">wygasła</Odznaka>;
  return <Odznaka rodzaj="ok">obowiązuje</Odznaka>;
}

function Streszczenie({ w }: { w: WierszRegulyAntysmogowej }) {
  const t = w.tresc;
  if (trescPusta(t)) return <span className="text-pomocniczy">treść do uzupełnienia</span>;
  const czesci = [
    t.zakazanePaliwa.length ? `zakaz paliw: ${t.zakazanePaliwa.map((p) => etykietyPaliw[p]).join(", ")}` : null,
    t.zakazaneKategorie.length ? `zakaz kategorii: ${t.zakazaneKategorie.map(nazwaKat).join(", ")}` : null,
    t.wymagaEkoprojektu ? "wymagany ekoprojekt" : null,
    t.wymaganaKlasa ? `klasa: ${t.wymaganaKlasa}` : null,
  ].filter(Boolean);
  return <span>{czesci.join("; ") || t.opis || t.nazwaUchwaly}</span>;
}

export default async function Przepisy({ searchParams }: { searchParams: Promise<{ edytuj?: string; historia?: string }> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) {
    return (
      <>
        <TytulPanelu tytul="Przepisy antysmogowe" opis="Reguły per województwo i wyjątki gminne." akcje={<Demo />} />
        <KomunikatDemo>Reguły antysmogowe są przechowywane w bazie danych. Uruchom aplikację z bazą (DATABASE_URL).</KomunikatDemo>
      </>
    );
  }
  const sp = await searchParams;
  const [wszystkie, wojewodztwa] = await Promise.all([regulyAntysmogowe(), db().wojewodztwo.findMany({ orderBy: { nazwa: "asc" } })]);
  const obecne = obecneWersje(wszystkie).sort((a, b) => a.woj.localeCompare(b.woj, "pl") || (a.gmina ?? "").localeCompare(b.gmina ?? "", "pl") || (a.obowiazujeOd?.getTime() ?? 0) - (b.obowiazujeOd?.getTime() ?? 0));
  const teraz = new Date().getTime();
  const edytowana = sp.edytuj ? obecne.find((w) => w.grupa === sp.edytuj) ?? null : null;
  const historia = sp.historia ? wszystkie.filter((w) => w.grupa === sp.historia).sort((a, b) => b.wersja - a.wersja) : [];
  const bezRegul = wojewodztwa.filter((w) => !obecne.some((r) => r.woj === w.nazwa && r.gmina == null));

  return (
    <>
      <TytulPanelu tytul="Przepisy antysmogowe" opis="Reguły per województwo i wyjątki gminne, z datami obowiązywania. Każda edycja tworzy nową wersję (historia i dziennik audytu). Urządzenia niedozwolone w regionie klienta nie są polecane w wyniku doboru i porównywarkach." />
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Treść reguł uzupełnia właściciel na podstawie uchwał sejmików i gmin. Bez reguły (albo z pustą treścią) klient nie widzi ostrzeżeń – status „brak reguły”.
      </p>

      <Sekcja tytul={`Reguły (${obecne.length})`}>
        {obecne.length === 0 ? (
          <p className="karta p-5 text-sm text-pomocniczy">Brak reguł. Dodaj pierwszą poniżej.</p>
        ) : (
          <Tabela naglowki={["Region", "Treść", "Od", "Do", "Stan", "Wersja", ""]}>
            {obecne.map((w) => (
              <tr key={w.grupa}>
                <td className="px-4 py-3 font-semibold">{region(w)} {w.demo && <Demo />}</td>
                <td className="px-4 py-3"><Streszczenie w={w} />{w.tresc.nazwaUchwaly && <span className="block text-xs text-pomocniczy">{w.tresc.nazwaUchwaly}</span>}</td>
                <td className="px-4 py-3">{dzien(w.obowiazujeOd) || "—"}</td>
                <td className="px-4 py-3">{dzien(w.obowiazujeDo) || "—"}</td>
                <td className="px-4 py-3">{stanDzis(w, teraz)}</td>
                <td className="px-4 py-3">{w.wersja}<span className="block text-xs text-pomocniczy">{w.zmienil ?? ""}</span></td>
                <td className="px-4 py-3 whitespace-nowrap"><Link className="link" href={`/panel/przepisy?edytuj=${w.grupa}#formularz`}>edytuj</Link> · <Link className="link" href={`/panel/przepisy?historia=${w.grupa}#historia`}>historia</Link></td>
              </tr>
            ))}
          </Tabela>
        )}
        {bezRegul.length > 0 && <p className="mt-3 text-sm text-pomocniczy">Województwa bez reguły wojewódzkiej ({bezRegul.length}): {bezRegul.map((w) => w.nazwa).join(", ")}.</p>}
      </Sekcja>

      {historia.length > 0 && (
        <section id="historia">
          <Sekcja tytul={`Historia: ${region(historia[0])}`}>
            <Tabela naglowki={["Wersja", "Treść", "Od", "Do", "Zmienił", "Zapisano"]}>
              {historia.map((w) => (
                <tr key={w.wersja}>
                  <td className="px-4 py-3 font-semibold">{w.wersja}</td>
                  <td className="px-4 py-3"><Streszczenie w={w} /></td>
                  <td className="px-4 py-3">{dzien(w.obowiazujeOd) || "—"}</td>
                  <td className="px-4 py-3">{dzien(w.obowiazujeDo) || "—"}</td>
                  <td className="px-4 py-3">{w.zmienil ?? "—"}</td>
                  <td className="px-4 py-3">{w.utworzono ? dataGodzina(w.utworzono) : "—"}</td>
                </tr>
              ))}
            </Tabela>
          </Sekcja>
        </section>
      )}

      <section id="formularz">
        <Sekcja tytul={edytowana ? `Edycja: ${region(edytowana)} (wersja ${edytowana.wersja + 1})` : "Dodaj regułę"} opis={edytowana ? undefined : "Reguła wojewódzka albo wyjątek gminny (gmina jako tekst – słownik gmin jest jeszcze pusty). Wyjątek gminny zastępuje w tej gminie regułę wojewódzką w całości – wpisz pełną treść obowiązującą w gminie."}>
          {edytowana && <p className="mb-3 text-sm"><Link href="/panel/przepisy#formularz" className="link">Anuluj edycję – dodaj nową regułę</Link></p>}
          <FormularzPrzepisow
            akcja={zapiszReguleAntysmogowa}
            grupa={edytowana?.grupa}
            region={edytowana ? region(edytowana) : undefined}
            tresc={edytowana?.tresc ?? pustaTresc()}
            od={dzien(edytowana?.obowiazujeOd ?? null)}
            do={dzien(edytowana?.obowiazujeDo ?? null)}
            wojewodztwa={wojewodztwa.map((w) => ({ id: w.id, nazwa: w.nazwa }))}
            kategorie={kategorie.map((k) => ({ slug: k.slug, nazwa: k.nazwa }))}
          />
        </Sekcja>
      </section>
    </>
  );
}
