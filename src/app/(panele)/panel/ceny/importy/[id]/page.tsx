import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { data, dataGodzina } from "@/lib/format";
import { kwotaDokladna as zl } from "@/lib/hurtownie/ceny";
import { skrotRaportu, type RaportImportu } from "@/lib/hurtownie/dopasowanie";
import { Tabela, TytulPanelu, Kafel } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { ETYKIETY_IMPORTU, SPOSOBY_DOPASOWANIA } from "@/components/panel/ceny/etykiety";
import { odrzuc, powiaz, przelicz, zatwierdz } from "../../akcje";

const LIMIT_LISTY = 200;

export default async function ImportCennika({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!bazaDostepna()) notFound();
  const im = await db().importCennika.findUnique({ where: { id }, include: { hurtownia: true, profil: { select: { nazwa: true } } } });
  if (!im) notFound();
  const r = (im.raport ?? { naglowki: [], brakKolumn: [], podglad: [], dopasowane: [], nowe: [], bledy: [] }) as unknown as RaportImportu;
  const produkty = await db().produkt.findMany({ where: { id: { in: r.dopasowane.slice(0, LIMIT_LISTY).map((d) => d.produktId) } }, select: { id: true, slug: true, model: true, producent: { select: { nazwa: true } } } });
  const nazwaProduktu = new Map(produkty.map((p) => [p.id, { slug: p.slug, nazwa: `${p.producent.nazwa} ${p.model}` }]));
  const podglad = im.status === "PODGLAD";
  const szerokosc = Math.max(0, ...r.podglad.map((w) => w.k.length));

  return (
    <>
      <Link href={`/panel/ceny/hurtownie/${im.hurtowniaId}`} className="link text-sm">← {im.hurtownia.nazwa}</Link>
      <div className="mt-3"><TytulPanelu tytul={`Import cennika: ${im.plikNazwa}`} opis={`${im.hurtownia.nazwa} · profil „${im.profil?.nazwa ?? "usunięty"}” · ${im.kodowanie ?? "?"} · separator ${im.separator ?? "?"} · ceny od ${data(im.obowiazujeOd)} · wczytał ${im.utworzyl} ${dataGodzina(im.utworzono)}`} akcje={im.demo ? <Demo /> : undefined} /></div>
      <p className="text-sm"><strong>Status:</strong> {ETYKIETY_IMPORTU[im.status]}{im.zdecydowal ? ` (${im.zdecydowal}, ${dataGodzina(im.zdecydowano!)})` : ""}</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Kafel etykieta="Dopasowane" wartosc={r.dopasowane.length} opis="zostaną zapisane jako nowe ceny w historii" />
        <Kafel etykieta="Nowe (bez produktu)" wartosc={r.nowe.length} opis="dopasuj ręcznie albo pomiń" />
        <Kafel etykieta="Błędy" wartosc={r.bledy.length + (r.brakKolumn.length ? 1 : 0)} opis="wiersze pominięte – numer linii i powód poniżej" />
      </div>

      {r.brakKolumn.length > 0 && (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-semibold">Profil nie pasuje do pliku – brak kolumn:</p>
          <ul className="list-disc pl-5">{r.brakKolumn.map((b) => <li key={b}>{b}</li>)}</ul>
          <p className="mt-2">Kolumny w pliku: {r.naglowki.length ? r.naglowki.map((n, i) => `#${i + 1} „${n}”`).join(", ") : "brak nagłówka (użyj numerów #1, #2…)"}. Popraw profil w <Link className="link" href={`/panel/ceny/hurtownie/${im.hurtowniaId}`}>ustawieniach hurtowni</Link> i przelicz.</p>
        </div>
      )}

      {podglad && (
        <div className="mt-6 flex flex-wrap gap-3">
          <FormularzAkcji akcja={zatwierdz.bind(null, im.id)} przycisk={`Zatwierdź i zapisz ${r.dopasowane.length} cen`} potwierdz="Zapisać ceny z tego pliku w historii cen?">
            {/* Skrót oglądanego raportu – serwer odmówi, jeśli po przeliczeniu dane są inne. */}
            <input type="hidden" name="skrot" value={skrotRaportu(r)} />
          </FormularzAkcji>
          <FormularzAkcji akcja={przelicz.bind(null, im.id)} przycisk="Przelicz z bieżącym profilem" drugi />
          <FormularzAkcji akcja={odrzuc.bind(null, im.id)} przycisk="Odrzuć import" drugi potwierdz="Odrzucić import? Ceny nie zostaną zapisane." />
        </div>
      )}

      <Sekcja tytul="Podgląd pierwszych wierszy pliku" opis="Dane bez zmian, tak jak w pliku (po dekodowaniu).">
        <div className="karta overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ramka bg-biel/60 text-pomocniczy"><tr><th className="px-3 py-2">Linia</th>{Array.from({ length: szerokosc }, (_, i) => <th key={i} className="px-3 py-2">#{i + 1}</th>)}</tr></thead>
            <tbody className="divide-y divide-ramka">
              {r.podglad.map((w) => <tr key={w.l}><td className="px-3 py-2 text-pomocniczy">{w.l}</td>{Array.from({ length: szerokosc }, (_, i) => <td key={i} className="px-3 py-2 whitespace-pre-wrap">{w.k[i] ?? ""}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </Sekcja>

      <Sekcja tytul={`Błędy (${r.bledy.length})`}>
        {r.bledy.length === 0 ? <p className="text-sm text-pomocniczy">Brak błędnych wierszy.</p> : (
          <Tabela naglowki={["Linia", "Powód"]}>
            {r.bledy.slice(0, LIMIT_LISTY).map((b, i) => <tr key={`${b.l}-${i}`}><td className="px-4 py-2">{b.l}</td><td className="px-4 py-2">{b.powod}</td></tr>)}
          </Tabela>
        )}
        {r.bledy.length > LIMIT_LISTY && <p className="mt-2 text-xs text-pomocniczy">Pokazano {LIMIT_LISTY} z {r.bledy.length}.</p>}
      </Sekcja>

      <Sekcja tytul={`Nowe – bez dopasowania (${r.nowe.length})`} opis="Kolejność dopasowania: EAN → kod producenta → ręczne powiązanie. Ręczne powiązanie zapamiętujemy dla tej hurtowni. Produktów nie tworzymy automatycznie.">
        {r.nowe.length === 0 ? <p className="text-sm text-pomocniczy">Wszystkie poprawne wiersze mają produkt.</p> : (
          <Tabela naglowki={["Linia", "EAN", "Kod producenta", "Nazwa", "Cena zakupu netto", podglad ? "Powiąż z produktem (slug)" : "Uwaga"]}>
            {r.nowe.slice(0, LIMIT_LISTY).map((n) => (
              <tr key={n.l}>
                <td className="px-4 py-2">{n.l}</td><td className="px-4 py-2">{n.ean ?? "–"}</td><td className="px-4 py-2">{n.kodProducenta ?? "–"}</td>
                <td className="px-4 py-2">{n.nazwa ?? "–"}{n.uwaga && <p className="text-xs text-amber-800">{n.uwaga}</p>}</td><td className="px-4 py-2">{zl(n.cena)}</td>
                <td className="px-4 py-2">{podglad ? (
                  <FormularzAkcji akcja={powiaz.bind(null, im.id, n.klucz)} przycisk="Powiąż" drugi className="flex flex-wrap items-center gap-2">
                    <input name="slug" className="pole min-h-10 w-48" placeholder="np. defro-smart-ekopell-16" aria-label={`Produkt dla linii ${n.l}`} list="produkty-slugi" />
                  </FormularzAkcji>
                ) : "–"}</td>
              </tr>
            ))}
          </Tabela>
        )}
        {podglad && r.nowe.length > 0 && <ListaSlugow />}
      </Sekcja>

      <Sekcja tytul={`Dopasowane (${r.dopasowane.length})`}>
        {r.dopasowane.length === 0 ? <p className="text-sm text-pomocniczy">Brak dopasowanych pozycji.</p> : (
          <Tabela naglowki={["Linia", "Produkt", "Dopasowanie", "Cena zakupu netto", "Dostępność", "Jednostka"]}>
            {r.dopasowane.slice(0, LIMIT_LISTY).map((d) => {
              const p = nazwaProduktu.get(d.produktId);
              return (
                <tr key={d.l}>
                  <td className="px-4 py-2">{d.l}</td>
                  <td className="px-4 py-2">{p ? <Link className="link" href={`/panel/produkty/${p.slug}`}>{p.nazwa}</Link> : d.produktId}</td>
                  <td className="px-4 py-2">{SPOSOBY_DOPASOWANIA[d.sposob]}</td><td className="px-4 py-2">{zl(d.cena)}</td>
                  <td className="px-4 py-2">{d.dostepnosc ?? "–"}</td><td className="px-4 py-2">{d.jednostka ?? "–"}</td>
                </tr>
              );
            })}
          </Tabela>
        )}
        {r.dopasowane.length > LIMIT_LISTY && <p className="mt-2 text-xs text-pomocniczy">Pokazano {LIMIT_LISTY} z {r.dopasowane.length}.</p>}
      </Sekcja>
    </>
  );
}

async function ListaSlugow() {
  const p = await db().produkt.findMany({ select: { slug: true }, orderBy: { slug: "asc" }, take: 2000 });
  return <datalist id="produkty-slugi">{p.map((x) => <option key={x.slug} value={x.slug} />)}</datalist>;
}
