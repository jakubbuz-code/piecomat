import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { kategoria, produkt as produktPoSlugu, produkty } from "@/lib/demo/katalog";
import { lokalizacjaZKodu } from "@/lib/demo/regiony";
import { rekomendowanyInstalator } from "@/lib/demo/operacje";
import { domyslneKalkulatora } from "@/lib/demo/cenniki";
import { pozycjePrac, type KluczPracy } from "@/lib/cenniki/pozycje";
import { wybierzStawke } from "@/lib/wycena";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { zbudujZestaw, etykietaKlasy, type StanKomina } from "@/lib/zestawy";
import { kwota } from "@/lib/format";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { dozwoloneWRegionie } from "@/lib/antysmog/reguly";
import type { Klasa } from "@/lib/typy";
import { Kalkulator, type DaneKalkulatora } from "./Kalkulator";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { cenyPubliczne } from "@/lib/hurtownie/cenyPubliczne";


export const metadata: Metadata = {
  title: "Policz dokładnie koszt z montażem",
  description: "Złóż koszt pozycja po pozycji: montaż, orurowanie, grzejniki, komin i osprzęt według schematu producenta. Wybierz urządzenie i zobacz szacunek.",
};

type SP = Record<string, string | string[] | undefined>;
const pierwszy = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const stany: StanKomina[] = ["brak", "bez_wkladu", "z_wkladem", "nie_wiem"];

export default async function StronaKalkulatora({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const kod = pierwszy(sp.kod).trim();
  const klasaFiltr = (["budzet", "srednia", "premium"] as const).find((k) => k === pierwszy(sp.klasa)) ?? "";
  const lok = lokalizacjaZKodu(kod);
  const wybrany = produktPoSlugu(pierwszy(sp.produkt));
  const lista = produkty.filter((p) => p.cenaBrutto != null && p.mocKw != null && (!klasaFiltr || p.klasa === klasaFiltr));

  let dane: DaneKalkulatora | null = null;
  if (wybrany && wybrany.cenaBrutto != null && wybrany.mocKw != null) {
    const woj = lok?.wojewodztwo ?? "";
    const powiat = lok?.powiat ?? "";
    const inst = lok ? rekomendowanyInstalator(woj, powiat, wybrany.kategoria) : null;
    const klasa: Klasa = wybrany.klasa ?? "srednia";
    const teraz = new Date();
    const [wiersze, regulaDotacji, przepisyRegionu, schematy] = await Promise.all([stawkiDoWyceny(lok ? woj : null, inst?.id), regulaDotacjiNaDzien(teraz), regulyAntysmogowe(lok ? woj : null), schematyDoDoboru()]);
    const ceny = await cenyPubliczne();
    const przepisy = dozwoloneWRegionie({ kategoria: wybrany.kategoria, ekoprojekt: wybrany.ekoprojekt }, przepisyRegionu, lok ? woj : null, lok?.gmina, teraz);
    const stawki = {} as DaneKalkulatora["stawki"];
    for (const p of pozycjePrac) {
      const s = wybierzStawke(wiersze, { pozycja: p.klucz, woj, powiat, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa });
      stawki[p.klucz as KluczPracy] = { kwota: s.kwota, czyj: s.czyj, demo: s.demo };
    }
    const zestawy = {} as DaneKalkulatora["zestawy"];
    let schemat: string | null = null;
    for (const s of stany) {
      const z = zbudujZestaw({ kategoria: wybrany.kategoria, mocKw: wybrany.mocKw, klasa, woj, powiat, komin: s, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa, stawki: wiersze, schematy, ceny });
      schemat = z?.schemat?.nazwa ?? schemat;
      zestawy[s] = {
        osprzet: z?.bom.filter((b) => b.rodzaj === "osprzet") ?? [],
        komin: z?.bom.filter((b) => b.rodzaj === "komin") ?? [],
        zalecenia: z?.zalecenia ?? [],
        doWeryfikacji: z?.doWeryfikacji ?? ["Brak zestawu w bazie dla tego urządzenia – osprzęt dobierze instalator."],
      };
    }
    dane = {
      produkt: { slug: wybrany.slug, nazwa: `${wybrany.producent} ${wybrany.model}`, kategoria: wybrany.kategoria, kategoriaNazwa: kategoria(wybrany.kategoria)?.nazwa ?? wybrany.kategoria, mocKw: wybrany.mocKw, cena: wybrany.cenaBrutto, klasa, demo: wybrany.demo },
      kod, woj, powiat, stawki, zestawy, schemat,
      pracaMontazu: wybrany.kategoria.startsWith("pompa") ? "montaz_pc" : wybrany.kategoria === "kociol-gazowy" ? "montaz_gaz" : "montaz_kociol",
      domyslne: { rurMb: domyslneKalkulatora.rurMb, zakres: domyslneKalkulatora.rurZakres, przebicia: domyslneKalkulatora.przebicia },
      instalator: inst ? inst.nazwa : null,
      // Reguła już wybrana na dziś – daty niepotrzebne po stronie klienta.
      regulaDotacji: regulaDotacji ? { wersja: regulaDotacji.wersja, dane: regulaDotacji.dane, demo: regulaDotacji.demo, obowiazujeOd: null, obowiazujeDo: null } : null,
      listaZum: wybrany.listaZum,
      przepisy: { status: przepisy.status, powod: przepisy.powod },
    };
  }

  return (
    <>
      <NaglowekStrony
        nadtytul="Koszt z montażem"
        tytul="Policz dokładnie"
        opis="Wybierz urządzenie i złóż koszt pozycja po pozycji: montaż, orurowanie, grzejniki, komin i osprzęt wg schematu producenta."
      />
      <Kontener className="pb-10">
        <form method="get" className="karta grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] lg:items-end print:hidden">
          <div>
            <label htmlFor="kod" className="etykieta">Kod pocztowy</label>
            <input id="kod" name="kod" defaultValue={kod} className="pole" inputMode="numeric" placeholder="np. 32-020" pattern="\d{2}-\d{3}" autoComplete="postal-code" />
          </div>
          <div>
            <label htmlFor="klasa" className="etykieta">Klasa sprzętu</label>
            <select id="klasa" name="klasa" defaultValue={klasaFiltr} className="pole">
              <option value="">Wszystkie</option>
              {(["budzet", "srednia", "premium"] as const).map((k) => <option key={k} value={k}>{etykietaKlasy[k]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="produkt" className="etykieta">Urządzenie</label>
            <select id="produkt" name="produkt" defaultValue={wybrany?.slug ?? ""} className="pole">
              <option value="" disabled>Wybierz z listy</option>
              {lista.map((p) => (
                <option key={p.slug} value={p.slug}>{p.producent} {p.model} · {p.mocKw} kW · {kwota(p.cenaBrutto)}{p.demo ? " (demo)" : ""}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="przycisk">Zastosuj</button>
        </form>
        {kod && !lok && <div className="mt-4"><Uwaga rodzaj="ostrzezenie">Kod pocztowy nierozpoznany. Bez lokalizacji nie znamy cennika, więc montaż wyceniamy po kontakcie.</Uwaga></div>}
        {lok && <p className="mt-3 text-sm text-pomocniczy">Lokalizacja: {lok.gmina}, pow. {lok.powiat}, woj. {lok.wojewodztwo} {lok.demo && <Demo />}</p>}
      </Kontener>
      <Kontener className="pb-10">
        {dane ? (
          <Kalkulator dane={dane} />
        ) : (
          <div className="karta p-6 text-pomocniczy">
            {wybrany ? "Wybrane urządzenie nie ma w bazie ceny lub mocy, więc wycena możliwa jest dopiero po kontakcie z instalatorem." : "Wybierz urządzenie z listy, aby zacząć. Nie wiesz, które? "}
            {!wybrany && <Link href="/dobor" className="link">Zacznij od doboru ogrzewania</Link>}
          </div>
        )}
      </Kontener>
    </>
  );
}
