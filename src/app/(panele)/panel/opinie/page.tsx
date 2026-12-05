import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { wczytajModul } from "@/lib/moduly/serwer";
import { ETYKIETY_OPINII } from "@/lib/opinie/reguly";
import { akcjaModeracja, akcjaUstawieniaOpinii } from "../obsluga-klienta/akcje";

export const dynamic = "force-dynamic";

export default async function Opinie({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <><TytulPanelu tytul="Opinie" /><p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p></>;
  const { status } = await searchParams;
  const filtr = status === "ZATWIERDZONA" || status === "ODRZUCONA" ? status : "OCZEKUJE";
  const [u, opinie] = await Promise.all([
    wczytajModul("opinie"),
    db().opinia.findMany({ where: { status: filtr }, orderBy: { utworzono: "asc" }, take: 200, include: { instalator: { select: { nazwa: true } }, zapytanie: { select: { numer: true } } } }),
  ]);
  return (
    <>
      <TytulPanelu tytul="Opinie (15b)" opis="Opinie wystawiają tylko klienci ze zrealizowanym zleceniem (zapisany montaż). Publikacja i wpływ na rekomendacje – tylko po włączeniu modułu."
        akcje={u.wlaczony ? <Odznaka rodzaj="ok">publikacja włączona</Odznaka> : <Odznaka>publikacja wyłączona</Odznaka>} />
      <Sekcja tytul="Ustawienia" opis="Główny przełącznik (publikacja) jest w zakładce Moduły.">
        <FormularzAkcji akcja={akcjaUstawieniaOpinii} przycisk="Zapisz" className="karta space-y-3 p-5">
          <label className="flex items-center gap-3"><input type="checkbox" name="zbieranie" defaultChecked={u.zbieranie} className="h-5 w-5" /> Zbieraj opinie (prośba po „montaż zakończony”)</label>
          <label className="flex items-center gap-3"><input type="checkbox" name="wplywNaRanking" defaultChecked={u.wplywNaRanking} className="h-5 w-5" /> Wpływ na rekomendacje instalatorów (działa tylko przy włączonej publikacji)</label>
          <div><label className="etykieta" htmlFor="zasady">Zasady publikacji opinii i informacja, jak je weryfikujemy (treść wgrywa admin)</label>
            <textarea id="zasady" name="zasady" rows={5} maxLength={5000} className="pole" defaultValue={u.zasady} placeholder="Do wgrania przez admina." /></div>
        </FormularzAkcji>
      </Sekcja>
      <Sekcja tytul="Moderacja">
        <nav className="mb-3 flex gap-2 text-sm">{(["OCZEKUJE", "ZATWIERDZONA", "ODRZUCONA"] as const).map((s) => <a key={s} href={`?status=${s}`} className={`rounded-full border px-3 py-1 ${s === filtr ? "border-granat bg-granat text-biel" : "border-ramka"}`}>{ETYKIETY_OPINII[s]}</a>)}</nav>
        <Tabela naglowki={["Data", "Zlecenie", "Instalator", "Ocena i komentarz", "Decyzja"]}>
          {opinie.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-pomocniczy">Brak opinii.</td></tr>}
          {opinie.map((o) => (
            <tr key={o.id} className="align-top">
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(o.utworzono)}</td>
              <td className="px-4 py-3 font-semibold">{o.zapytanie.numer}{o.demo && <> <Odznaka rodzaj="demo">demo</Odznaka></>}</td>
              <td className="px-4 py-3">{o.instalator.nazwa}</td>
              <td className="px-4 py-3"><span className="text-plomien">{"★".repeat(o.ocena)}</span><span className="text-popiol">{"★".repeat(5 - o.ocena)}</span>
                {o.komentarz && <p className="mt-1 max-w-md">{o.komentarz}</p>}
                {o.odpowiedz && <p className="mt-1 border-l-2 border-ramka pl-2 text-pomocniczy">Odpowiedź: {o.odpowiedz}</p>}</td>
              <td className="px-4 py-3">
                {o.moderowal && <p className="mb-2 text-xs text-pomocniczy">{o.moderowal}{o.powodOdrzucenia ? `: ${o.powodOdrzucenia}` : ""}</p>}
                <FormularzAkcji akcja={akcjaModeracja.bind(null, o.id)} przycisk="Zapisz decyzję" drugi className="space-y-2 [&>button]:px-3 [&>button]:py-1 [&>button]:text-xs">
                  <select name="decyzja" className="pole" defaultValue={o.status === "ODRZUCONA" ? "ODRZUCONA" : "ZATWIERDZONA"} aria-label="Decyzja"><option value="ZATWIERDZONA">Zatwierdź</option><option value="ODRZUCONA">Odrzuć</option></select>
                  <input name="powod" className="pole" maxLength={500} placeholder="Powód odrzucenia" aria-label="Powód odrzucenia" />
                </FormularzAkcji>
              </td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
