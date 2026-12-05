import Link from "next/link";
import { db } from "@/lib/db";
import { data as dataPl } from "@/lib/format";
import { Tabela } from "@/components/panel/Powloka";
import { Sekcja, SwiatloLicencji } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { RODZAJE_DOKUMENTOW } from "@/lib/produkty/dokumenty";
import { licencjaZBazy } from "@/lib/katalog/mapowanie";
import { dodajDokument, dodajGrafike, usunDokument } from "../../producenci/akcje";

/** Dokumenty producenta (karta, DTR, schematy, deklaracje) i grafiki produktu z licencją (sekcje 5, 5b). */
export async function DokumentyIGrafiki({ produktId }: { produktId: string }) {
  const [dokumenty, grafiki] = await Promise.all([
    db().dokument.findMany({ where: { produktId }, orderBy: { rodzaj: "asc" } }),
    db().grafika.findMany({ where: { produktId }, orderBy: { data: "desc" } }),
  ]);
  return (
    <>
      <Sekcja tytul="Dokumenty producenta" opis="Źródło prawdy o urządzeniu (zasada 2). Na stronie publicznej pokazujemy link do dokumentu producenta.">
        <Tabela naglowki={["Rodzaj", "Nazwa", "Data dokumentu", ""]}>
          {dokumenty.length === 0 && <tr><td colSpan={4} className="px-4 py-4 text-pomocniczy">Brak dokumentów – do uzupełnienia.</td></tr>}
          {dokumenty.map((d) => (
            <tr key={d.id}>
              <td className="px-4 py-3">{RODZAJE_DOKUMENTOW[d.rodzaj as keyof typeof RODZAJE_DOKUMENTOW] ?? d.rodzaj}</td>
              <td className="px-4 py-3"><a className="link" href={d.url} target="_blank" rel="noopener noreferrer">{d.nazwa}</a></td>
              <td className="px-4 py-3">{d.data ? dataPl(d.data) : "brak"}</td>
              <td className="px-4 py-3"><FormularzAkcji akcja={usunDokument.bind(null, d.id)} przycisk="Usuń" drugi potwierdz="Usunąć dokument?" /></td>
            </tr>
          ))}
        </Tabela>
        <FormularzAkcji akcja={dodajDokument.bind(null, produktId)} przycisk="Dodaj dokument" className="karta mt-4 grid gap-3 p-5 md:grid-cols-2">
          <div><label className="etykieta" htmlFor="dok-rodzaj">Rodzaj</label><select id="dok-rodzaj" name="rodzaj" className="pole">{Object.entries(RODZAJE_DOKUMENTOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="etykieta" htmlFor="dok-nazwa">Nazwa</label><input id="dok-nazwa" name="nazwa" className="pole" required /></div>
          <div><label className="etykieta" htmlFor="dok-url">Adres (https)</label><input id="dok-url" name="url" type="url" className="pole" required placeholder="https://" /></div>
          <div><label className="etykieta" htmlFor="dok-data">Data dokumentu</label><input id="dok-data" name="data" type="date" className="pole" /></div>
        </FormularzAkcji>
      </Sekcja>
      <Sekcja tytul="Zdjęcia i grafiki" opis="Nowa grafika ma status czerwony. Publicznie pokazujemy wyłącznie grafiki zatwierdzone na zielono w „Producenci i licencje”.">
        <Tabela naglowki={["Adres", "Właściciel praw", "Licencja", "Notatka o zgodzie"]}>
          {grafiki.length === 0 && <tr><td colSpan={4} className="px-4 py-4 text-pomocniczy">Brak grafik – na stronie placeholder.</td></tr>}
          {grafiki.map((g) => (
            <tr key={g.id}>
              <td className="max-w-xs truncate px-4 py-3"><a className="link" href={g.url} target="_blank" rel="noopener noreferrer">{g.url}</a></td>
              <td className="px-4 py-3">{g.wlasciciel ?? "brak danych"}</td>
              <td className="px-4 py-3"><SwiatloLicencji licencja={licencjaZBazy(g.licencja)} /></td>
              <td className="px-4 py-3 text-xs">{g.notatka ?? "—"}</td>
            </tr>
          ))}
        </Tabela>
        <p className="mt-2 text-sm"><Link className="link" href="/panel/producenci#grafiki">Zatwierdzanie grafik</Link></p>
        <FormularzAkcji akcja={dodajGrafike.bind(null, produktId)} przycisk="Dodaj grafikę" className="karta mt-4 grid gap-3 p-5 md:grid-cols-3">
          <div><label className="etykieta" htmlFor="gr-url">Adres (https)</label><input id="gr-url" name="url" type="url" className="pole" required placeholder="https://" /></div>
          <div><label className="etykieta" htmlFor="gr-wl">Właściciel praw</label><input id="gr-wl" name="wlasciciel" className="pole" /></div>
          <div><label className="etykieta" htmlFor="gr-n">Notatka</label><input id="gr-n" name="notatka" className="pole" /></div>
        </FormularzAkcji>
      </Sekcja>
    </>
  );
}
