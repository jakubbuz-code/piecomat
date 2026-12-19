import Link from "next/link";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Uwaga } from "@/components/ui/Sekcja";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { pozycjeZBazy, progOdchylenia, regionyInstalatorow, wszystkieStawki } from "@/lib/cenniki/serwer";
import { aktualneStawki, odchylenieProc, przekraczaProg, wybierzStawke } from "@/lib/cenniki/wybor";
import { kwota } from "@/lib/format";
import { DoWyjasnienia, FormularzProgu } from "./Formularze";

export const dynamic = "force-dynamic";

export default async function Odchylenia() {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) {
    return (
      <>
        <TytulPanelu tytul="Odchylenia stawek instalatorów" akcje={<Demo />} />
        <KomunikatDemo>Porównanie stawek wymaga bazy danych.</KomunikatDemo>
      </>
    );
  }
  const [prog, pozycje, instalatorzy, wiersze, regionalne] = await Promise.all([
    progOdchylenia(),
    pozycjeZBazy(),
    db().instalator.findMany({ select: { id: true, nazwa: true, demo: true } }),
    wszystkieStawki({ tylkoInstalatorzy: true }),
    wszystkieStawki({ instalatorId: null }),
  ]);
  const naglowek = (
    <TytulPanelu tytul="Odchylenia stawek instalatorów" opis="Stawki instalatorów w porównaniu z cennikiem regionalnym."
      akcje={<Link href="/panel/cenniki" className="przycisk-drugi">Cennik regionalny</Link>} />
  );
  if (prog == null) {
    return (
      <>
        {naglowek}
        <Uwaga rodzaj="ostrzezenie">Ustaw próg odchylenia, aby włączyć porównanie. Do tego czasu stawki instalatorów nie są oznaczane.</Uwaga>
        <div className="mt-4"><FormularzProgu prog={null} /></div>
      </>
    );
  }

  const nazwaPoz = (k: string) => pozycje.find((p) => p.klucz === k)?.nazwa ?? k;
  const firmy = new Map(instalatorzy.map((i) => [i.id, i]));
  const idInstalatorow = [...new Set(wiersze.map((w) => w.instalatorId!))];
  const [regiony, oznaczone] = await Promise.all([
    regionyInstalatorow(idInstalatorow),
    db().stawkaPrac.findMany({ where: { instalatorId: { not: null }, OR: [{ doWyjasnienia: true }, { notatkaNadzoru: { not: null } }] }, select: { id: true, notatkaNadzoru: true } }),
  ]);
  const notatki = new Map(oznaczone.map((r) => [r.id, r.notatkaNadzoru]));

  type Pozycja = { klucz: string; id: string; instalator: string; demo: boolean; pozycja: string; zakres: string; stawka: number; regionalna: number | null; czyj: string; odch: number | null; doWyj: boolean; notatka: string | null };
  const wynik: Pozycja[] = [];
  for (const w of aktualneStawki(wiersze)) {
    if (w.kwota == null) continue;
    // Stawka ogólna: porównanie z cennikiem regionalnym każdego województwa z obszaru instalatora.
    const cele = w.woj ? [{ woj: w.woj, powiat: w.powiat }] : (regiony.get(w.instalatorId!) ?? []).map((r) => ({ woj: r.nazwa, powiat: null as string | null }));
    for (const c of cele) {
      const reg = wybierzStawke(regionalne, { pozycja: w.pozycja, woj: c.woj, powiat: c.powiat, instalatorId: null });
      const odch = odchylenieProc(w.kwota, reg.kwota);
      if (!przekraczaProg(odch, prog) && !w.doWyjasnienia) continue;
      wynik.push({
        klucz: `${w.id}|${c.woj}`, id: w.id!, instalator: firmy.get(w.instalatorId!)?.nazwa ?? w.instalatorId!, demo: !!w.demo,
        pozycja: nazwaPoz(w.pozycja),
        zakres: w.powiat ? `powiat ${w.powiat} (${w.woj})` : w.woj ? `województwo ${w.woj}` : `ogólna – porównanie: ${c.woj}`,
        stawka: w.kwota, regionalna: reg.kwota, czyj: reg.czyj, odch, doWyj: !!w.doWyjasnienia, notatka: notatki.get(w.id!) ?? null,
      });
    }
  }
  wynik.sort((a, b) => Number(b.doWyj) - Number(a.doWyj) || Math.abs(b.odch ?? 0) - Math.abs(a.odch ?? 0));

  return (
    <>
      {naglowek}
      <FormularzProgu prog={prog} />
      <Sekcja tytul={`Powyżej progu ${prog}% lub oznaczone do wyjaśnienia (${wynik.length})`}
        opis="Bez stawki regionalnej nie liczymy odchylenia. Zmiana stawki przez instalatora tworzy nowy wpis – oznaczenie trzeba wtedy ustawić ponownie.">
        <Tabela naglowki={["Instalator", "Pozycja", "Zakres", "Stawka instalatora", "Regionalna", "Odchylenie", "Do wyjaśnienia"]}>
          {wynik.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-pomocniczy">Brak stawek z odchyleniem powyżej progu.</td></tr>}
          {wynik.map((r) => (
            <tr key={r.klucz}>
              <td className="px-4 py-3 font-semibold">{r.instalator} {r.demo && <Demo />}</td>
              <td className="px-4 py-3">{r.pozycja}</td>
              <td className="px-4 py-3">{r.zakres}</td>
              <td className="px-4 py-3">{kwota(r.stawka)}</td>
              <td className="px-4 py-3">{r.regionalna == null ? "brak" : kwota(r.regionalna)}<span className="block text-xs text-pomocniczy">{r.czyj}</span></td>
              <td className="px-4 py-3">{r.odch == null ? "—" : <Odznaka rodzaj={przekraczaProg(r.odch, prog) ? "blad" : "neutralna"}>{r.odch > 0 ? "+" : ""}{Math.round(r.odch)}%</Odznaka>}</td>
              <td className="px-4 py-3"><DoWyjasnienia id={r.id} zaznaczone={r.doWyj} notatka={r.notatka} /></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
