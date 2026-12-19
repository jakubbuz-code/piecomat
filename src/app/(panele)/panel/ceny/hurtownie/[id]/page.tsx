import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { data, dataGodzina } from "@/lib/format";
import { POLA_MAPOWANIA, type ProfilKolumn } from "@/lib/hurtownie/mapowanie";
import { LIMIT_CENNIKA } from "@/lib/hurtownie/serwer";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { WczytajCennik } from "@/components/panel/ceny/WczytajCennik";
import { DZIESIETNE, ETYKIETY_IMPORTU, KODOWANIA, SEPARATORY } from "@/components/panel/ceny/etykiety";
import { zapiszProfil } from "../../akcje";

interface DaneProfilu { id?: string; nazwa: string; kodowanie: string; separator: string; dziesietny: string; naglowek: boolean; pominWierszy: number; kolumny: ProfilKolumn }

function FormularzProfilu({ hurtowniaId, p }: { hurtowniaId: string; p: DaneProfilu }) {
  const pre = p.id ?? "nowy";
  return (
    <FormularzAkcji akcja={zapiszProfil.bind(null, hurtowniaId)} przycisk={p.id ? "Zapisz profil" : "Dodaj profil"} className="space-y-4">
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 md:grid-cols-5">
        <div className="md:col-span-2"><label className="etykieta" htmlFor={`${pre}-nazwa`}>Nazwa profilu</label><input id={`${pre}-nazwa`} name="nazwa" className="pole" defaultValue={p.nazwa} required maxLength={60} /></div>
        <div><label className="etykieta" htmlFor={`${pre}-kod`}>Kodowanie</label><select id={`${pre}-kod`} name="kodowanie" className="pole" defaultValue={p.kodowanie}>{KODOWANIA.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select></div>
        <div><label className="etykieta" htmlFor={`${pre}-sep`}>Separator</label><select id={`${pre}-sep`} name="separator" className="pole" defaultValue={p.separator}>{SEPARATORY.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select></div>
        <div><label className="etykieta" htmlFor={`${pre}-dz`}>Znak dziesiętny</label><select id={`${pre}-dz`} name="dziesietny" className="pole" defaultValue={p.dziesietny}>{DZIESIETNE.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select></div>
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="naglowek" defaultChecked={p.naglowek} /> Pierwszy wiersz to nagłówek</label>
        <div><label className="etykieta" htmlFor={`${pre}-pomin`}>Pomiń wierszy na początku</label><input id={`${pre}-pomin`} name="pominWierszy" type="number" min={0} max={50} className="pole w-32" defaultValue={p.pominWierszy} /></div>
      </div>
      <fieldset className="rounded-xl border border-popiol p-4">
        <legend className="px-2 text-sm font-semibold">Kolumna pliku → pole</legend>
        <p className="mb-3 text-xs text-pomocniczy">Wpisz nazwę kolumny z nagłówka pliku albo numer kolumny w postaci #1, #2… Wymagane: cena zakupu netto oraz EAN lub kod producenta.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {POLA_MAPOWANIA.map((pole) => (
            <div key={pole.klucz}><label className="etykieta" htmlFor={`${pre}-k-${pole.klucz}`}>{pole.etykieta}{pole.wymagane ? " *" : ""}</label>
              <input id={`${pre}-k-${pole.klucz}`} name={`k_${pole.klucz}`} className="pole" defaultValue={p.kolumny[pole.klucz] ?? ""} placeholder="nie mapuj" maxLength={80} /></div>
          ))}
        </div>
      </fieldset>
    </FormularzAkcji>
  );
}

export default async function Hurtownia({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!bazaDostepna()) notFound();
  const h = await db().hurtownia.findUnique({
    where: { id },
    include: { profile: { orderBy: { nazwa: "asc" } }, importy: { orderBy: { utworzono: "desc" }, take: 20 }, _count: { select: { powiazania: true, ceny: true } } },
  });
  if (!h) notFound();
  const dzis = dzienWarszawa();
  return (
    <>
      <Link href="/panel/ceny" className="link text-sm">← Ceny i import</Link>
      <div className="mt-3"><TytulPanelu tytul={h.nazwa} opis={`Hurtownia · ${h._count.ceny} cen w historii · ${h._count.powiazania} ręcznych powiązań produktów`} akcje={h.demo ? <Demo /> : undefined} /></div>
      {h.notatka && <p className="text-sm text-pomocniczy">{h.notatka}</p>}

      <Sekcja tytul="Wczytaj cennik (CSV)" opis="Proponowany format: jeden wiersz = jeden produkt; kolumny np. EAN; kod_producenta; nazwa; cena_zakupu_netto; dostepnosc; jednostka. Separator „;” lub „,”, przecinek dziesiętny, UTF-8 albo Windows-1250.">
        <div className="karta p-5"><WczytajCennik hurtowniaId={h.id} profile={h.profile.map((p) => ({ id: p.id, nazwa: p.nazwa }))} dzis={dzis} limitMb={LIMIT_CENNIKA / 1024 / 1024} /></div>
      </Sekcja>

      <Sekcja tytul="Profile mapowania kolumn">
        <div className="space-y-4">
          {h.profile.map((p) => (
            <details key={p.id} className="karta p-5">
              <summary className="cursor-pointer font-semibold">{p.nazwa} <span className="text-xs font-normal text-pomocniczy">· zmieniono {dataGodzina(p.zmieniono)}{p.zmienil ? ` przez ${p.zmienil}` : ""}</span></summary>
              <div className="mt-4"><FormularzProfilu hurtowniaId={h.id} p={{ ...p, kolumny: (p.kolumny ?? {}) as ProfilKolumn }} /></div>
            </details>
          ))}
          <details className="karta p-5" open={h.profile.length === 0}>
            <summary className="cursor-pointer font-semibold">Nowy profil</summary>
            <div className="mt-4"><FormularzProfilu hurtowniaId={h.id} p={{ nazwa: "", kodowanie: "auto", separator: "auto", dziesietny: "auto", naglowek: true, pominWierszy: 0, kolumny: {} }} /></div>
          </details>
        </div>
      </Sekcja>

      <Sekcja tytul="Importy">
        {h.importy.length === 0 ? <p className="text-sm text-pomocniczy">Brak importów.</p> : (
          <Tabela naglowki={["Kiedy", "Plik", "Obowiązuje od", "Dopasowane", "Nowe", "Błędy", "Status"]}>
            {h.importy.map((i) => (
              <tr key={i.id}>
                <td className="px-4 py-3"><Link className="link" href={`/panel/ceny/importy/${i.id}`}>{dataGodzina(i.utworzono)}</Link></td>
                <td className="px-4 py-3">{i.plikNazwa}</td>
                <td className="px-4 py-3">{data(i.obowiazujeOd)}</td>
                <td className="px-4 py-3">{i.dopasowane}</td><td className="px-4 py-3">{i.nowe}</td><td className="px-4 py-3">{i.bledy}</td>
                <td className="px-4 py-3">{ETYKIETY_IMPORTU[i.status]}</td>
              </tr>
            ))}
          </Tabela>
        )}
      </Sekcja>
    </>
  );
}
