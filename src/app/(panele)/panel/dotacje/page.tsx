import Link from "next/link";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzDotacji } from "@/components/panel/dotacje/Formularze";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { kategorie } from "@/lib/demo/katalog";
import { wersjeRegulDotacji } from "@/lib/dotacje/serwer";
import { DO_UZUPELNIENIA, dzienPL, etykietyPoziomow, poziomy, pustaRegula, regulaNaDzien } from "@/lib/dotacje/reguly";
import { dataGodzina } from "@/lib/format";
import { zapiszReguleDotacji } from "./akcje";

export const dynamic = "force-dynamic";

const dzien = (d: Date | null) => (d ? dzienPL(d) : "");

export default async function Dotacje({ searchParams }: { searchParams: Promise<{ wersja?: string }> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) {
    return (
      <>
        <TytulPanelu tytul="Dotacje – Czyste Powietrze" opis="Wersjonowana tabela reguł programu." akcje={<Demo />} />
        <KomunikatDemo>Reguły dotacji są przechowywane w bazie danych. Uruchom aplikację z bazą (DATABASE_URL).</KomunikatDemo>
      </>
    );
  }
  const sp = await searchParams;
  const wersje = await wersjeRegulDotacji();
  const dzis = regulaNaDzien(wersje, new Date());
  const ostatnia = wersje[0] ?? null;
  const podglad = sp.wersja ? wersje.find((w) => String(w.wersja) === sp.wersja) ?? null : null;
  const baza = podglad ?? ostatnia;
  const pusteKwoty = !wersje.some((w) => Object.values(w.dane.kwoty).some((k) => poziomy.some((p) => k[p].kwotaMax != null)));

  return (
    <>
      <TytulPanelu tytul="Dotacje – Czyste Powietrze" opis="Jedna wersjonowana tabela reguł: progi dochodowe, poziomy, kwoty maksymalne per kategoria źródła, wymagania i daty obowiązywania. Każdy zapis tworzy nową wersję." />
      {pusteKwoty && (
        <p className="rounded-xl border border-dotacja/25 bg-dotacja/10 px-4 py-3 text-sm text-dotacja">
          Pola liczbowe są puste – {DO_UZUPELNIENIA}. Do czasu uzupełnienia klient widzi „do weryfikacji” zamiast kwoty dotacji.
        </p>
      )}

      <Sekcja tytul="Reguły stałe (ze specyfikacji)">
        <ul className="karta list-disc space-y-1 p-5 pl-9 text-sm">
          <li>Kotły gazowe nie są wspierane – zawsze „niekwalifikowane”.</li>
          <li>Od 1.01.2027 program nie wspiera ogrzewania elektrycznego innego niż pompy ciepła (kategoria „Kotły i ogrzewanie elektryczne”). Przed tą datą – według kwot w regule.</li>
          <li>Zestaw bez montażu – według flagi poniżej, domyślnie „nie”.</li>
        </ul>
      </Sekcja>

      <Sekcja tytul="Wersje reguł" opis={dzis ? `Dziś obowiązuje wersja ${dzis.wersja}.` : "Dziś nie obowiązuje żadna wersja – klient widzi „do weryfikacji”."}>
        {wersje.length === 0 ? (
          <p className="karta p-5 text-sm text-pomocniczy">Brak wersji. Zapisz pierwszą wersję poniżej (puste pola zostaną zapisane jako „do uzupełnienia”).</p>
        ) : (
          <Tabela naglowki={["Wersja", "Obowiązuje od", "Obowiązuje do", "Zatwierdził", "Zapisano", "Uzupełnione kwoty", ""]}>
            {wersje.map((w) => {
              const n = Object.values(w.dane.kwoty).reduce((a, k) => a + poziomy.filter((p) => k[p].kwotaMax != null).length, 0);
              return (
                <tr key={w.wersja} className={w.wersja === baza?.wersja ? "bg-biel/70" : ""}>
                  <td className="px-4 py-3 font-semibold">{w.wersja} {dzis?.wersja === w.wersja && <Odznaka rodzaj="ok">obowiązuje</Odznaka>} {w.demo && <Demo />}</td>
                  <td className="px-4 py-3">{dzien(w.obowiazujeOd) || "bez ograniczenia"}</td>
                  <td className="px-4 py-3">{dzien(w.obowiazujeDo) || "bez ograniczenia"}</td>
                  <td className="px-4 py-3">{w.zatwierdzil ?? "—"}</td>
                  <td className="px-4 py-3">{dataGodzina(w.utworzono)}{w.notatka && <span className="block text-xs text-pomocniczy">{w.notatka}</span>}</td>
                  <td className="px-4 py-3">{n === 0 ? <span className="text-pomocniczy">brak – do uzupełnienia</span> : n}</td>
                  <td className="px-4 py-3"><Link className="link" href={`/panel/dotacje?wersja=${w.wersja}`}>wczytaj do formularza</Link></td>
                </tr>
              );
            })}
          </Tabela>
        )}
      </Sekcja>

      <Sekcja tytul={baza ? `Nowa wersja (na podstawie wersji ${baza.wersja})` : "Pierwsza wersja"} opis={`Zapis nie zmienia istniejących wersji – tworzy wersję ${(ostatnia?.wersja ?? 0) + 1}. Poziomy: ${poziomy.map((p) => etykietyPoziomow[p]).join(", ")}.`}>
        <FormularzDotacji
          akcja={zapiszReguleDotacji}
          klucz={String(baza?.wersja ?? 0)}
          dane={baza?.dane ?? pustaRegula()}
          od={dzien(baza?.obowiazujeOd ?? null)}
          do={dzien(baza?.obowiazujeDo ?? null)}
          kategorie={kategorie.map((k) => ({ slug: k.slug, nazwa: k.nazwa }))}
        />
      </Sekcja>

      <p className="mt-6 text-sm text-pomocniczy">Przepisy antysmogowe: <Link href="/panel/przepisy" className="link">osobny panel</Link>.</p>
    </>
  );
}
