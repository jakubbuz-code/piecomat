import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { ktoZmienil, wczytajModul } from "@/lib/moduly/serwer";
import { brakiFinansowania } from "@/lib/finansowanie/reguly";
import { zlote } from "@/lib/portfel/ustawienia";
import { akcjaUstawieniaFinansowania } from "../obsluga-klienta/akcje";

export const dynamic = "force-dynamic";

const zl = (g: number | null) => (g == null ? "" : (g / 100).toFixed(2).replace(".", ","));
const Pole = ({ n, e, w, typ = "text", podp }: { n: string; e: string; w: string | number | null; typ?: string; podp?: string }) => (
  <div><label className="etykieta" htmlFor={n}>{e}</label><input id={n} name={n} type={typ} step="any" className="pole" defaultValue={w ?? ""} placeholder={podp ?? "od partnera"} /></div>
);

export default async function Finansowanie() {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <><TytulPanelu tytul="Finansowanie" /><p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p></>;
  const [u, zmiana, wnioski] = await Promise.all([wczytajModul("finansowanie"), ktoZmienil("finansowanie"), db().wniosekFinansowania.findMany({ orderBy: { utworzono: "desc" }, take: 100, include: { zapytanie: { select: { numer: true } } } })]);
  const braki = brakiFinansowania(u);
  const p = u.przyklad;
  return (
    <>
      <TytulPanelu tytul="Finansowanie (15e)" opis="Adapter partnera finansowego (atrapa do czasu wyboru partnera – poza trybem demo moduł jest wtedy ukryty). Piecomat nie liczy rat: klient widzi wyłącznie przykład reprezentatywny partnera – żadnych własnych stóp ani RRSO."
        akcje={braki.length ? <Odznaka rodzaj="weryfikacja">moduł ukryty</Odznaka> : <Odznaka rodzaj="ok">widoczny dla klientów</Odznaka>} />
      {braki.length > 0 && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Moduł jest ukryty dla klientów. Brakuje: {braki.join(", ")}.</p>}
      <Sekcja tytul="Parametry partnera" opis={`Wpisuj tylko wartości przekazane przez partnera. Puste pole = moduł ukryty. ${zmiana ? `Ostatnia zmiana: ${zmiana.zatwierdzil}.` : ""}`}>
        <FormularzAkcji akcja={akcjaUstawieniaFinansowania} przycisk="Zapisz parametry" className="karta space-y-5 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
            <Pole n="partner" e="Partner finansowy (nazwa)" w={u.partner} podp="do wyboru" />
            <Pole n="rrso" e="RRSO (%)" w={u.rrsoProc} typ="number" />
            <Pole n="oprocentowanie" e="Oprocentowanie nominalne roczne (%)" w={u.oprocentowanieProc} typ="number" />
            <Pole n="prowizja" e="Prowizja (% kwoty)" w={u.prowizjaProc} typ="number" />
            <Pole n="okresy" e="Okresy (mies., po przecinku)" w={u.okresyMies.join(", ")} />
            <Pole n="kwotaMin" e="Kwota min. (zł)" w={zl(u.kwotaMinGrosze)} />
            <Pole n="kwotaMax" e="Kwota maks. (zł)" w={zl(u.kwotaMaxGrosze)} />
          </div>
          <fieldset className="rounded-2xl border border-ramka p-4">
            <legend className="px-2 font-semibold">Przykład reprezentatywny (wszystkie pola od partnera)</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
              <Pole n="pKwota" e="Całkowita kwota kredytu (zł)" w={zl(p.kwotaKredytuGrosze)} />
              <Pole n="pOkres" e="Okres (mies.)" w={p.okresMies} typ="number" />
              <Pole n="pLiczbaRat" e="Liczba rat" w={p.liczbaRat} typ="number" />
              <Pole n="pRata" e="Wysokość raty (zł)" w={zl(p.rataGrosze)} />
              <Pole n="pOprocentowanie" e="Oprocentowanie (%)" w={p.oprocentowanieProc} typ="number" />
              <Pole n="pRrso" e="RRSO (%)" w={p.rrsoProc} typ="number" />
              <Pole n="pProwizja" e="Prowizja (zł)" w={zl(p.prowizjaGrosze)} />
              <Pole n="pKoszt" e="Całkowity koszt kredytu (zł)" w={zl(p.calkowityKosztGrosze)} />
              <Pole n="pDoZaplaty" e="Całkowita kwota do zapłaty (zł)" w={zl(p.calkowitaKwotaDoZaplatyGrosze)} />
              <Pole n="pData" e="Data wyliczenia" w={p.dataWyliczenia} typ="date" />
            </div>
          </fieldset>
        </FormularzAkcji>
      </Sekcja>
      <Sekcja tytul={`Wnioski przekazane partnerowi (${wnioski.length})`} opis="Dane trafiają do partnera tylko po osobnej zgodzie klienta (log zgód).">
        <Tabela naglowki={["Data", "Zapytanie", "Partner", "Kwota", "Okres", "Status"]}>
          {wnioski.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak wniosków.</td></tr>}
          {wnioski.map((w) => (
            <tr key={w.id}><td className="px-4 py-3">{dataGodzina(w.utworzono)}</td><td className="px-4 py-3 font-semibold">{w.zapytanie.numer}</td><td className="px-4 py-3">{w.partner}</td>
              <td className="px-4 py-3">{zlote(w.kwotaGrosze)}</td><td className="px-4 py-3">{w.okresMies} mies.</td><td className="px-4 py-3">{w.status}<span className="block text-xs text-pomocniczy">{w.odpowiedz}</span></td></tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
