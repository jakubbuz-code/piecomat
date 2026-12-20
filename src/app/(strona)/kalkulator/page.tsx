import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { rekomendowanyInstalator } from "@/lib/przydzialy/serwer";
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
import { schematyDoDoboru, wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { KalkulatorMocy, type StanKalkulatoraMocy } from "./KalkulatorMocy";
import { sprawdzKod } from "@/components/strona/akcjePrzewodnika";
import { daneZParametrow } from "@/lib/parametry";

export const metadata: Metadata = {
  alternates: { canonical: "/kalkulator" },
  title: "Kalkulator mocy i kosztu ogrzewania",
  description: "Policz zapotrzebowanie domu na moc grzewczą (metraż, rok budowy, ocieplenie, domownicy) z wyjaśnieniem, jak liczymy. Potem złóż koszt z montażem pozycja po pozycji.",
};

type SP = Record<string, string | string[] | undefined>;
const pierwszy = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const stany: StanKomina[] = ["brak", "bez_wkladu", "z_wkladem", "nie_wiem"];

export default async function StronaKalkulatora({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const kod = pierwszy(sp.kod).trim();
  const klasaFiltr = (["budzet", "srednia", "premium"] as const).find((k) => k === pierwszy(sp.klasa)) ?? "";
  const lok = await lokalizacja(kod);
  const katalog = await pobierzKatalog();
  const wybrany = katalog.produkt(pierwszy(sp.produkt));
  const lista = katalog.produkty.filter((p) => p.cenaBrutto != null && p.mocKw != null && (!klasaFiltr || p.klasa === klasaFiltr));

  let dane: DaneKalkulatora | null = null;
  if (wybrany && wybrany.cenaBrutto != null && wybrany.mocKw != null) {
    const woj = lok?.wojewodztwo ?? "";
    const powiat = lok?.powiat ?? "";
    const inst = lok ? await rekomendowanyInstalator(woj, powiat, wybrany.kategoria) : null;
    const klasa: Klasa = wybrany.klasa ?? "srednia";
    const teraz = new Date();
    const [wiersze, regulaDotacji, przepisyRegionu, schematy] = await Promise.all([stawkiDoWyceny(lok ? woj : null, inst?.id), regulaDotacjiNaDzien(teraz), regulyAntysmogowe(lok ? woj : null), schematyDoDoboru()]);
    const przepisy = dozwoloneWRegionie({ kategoria: wybrany.kategoria, ekoprojekt: wybrany.ekoprojekt }, przepisyRegionu, lok ? woj : null, lok?.gmina, teraz);
    const stawki = {} as DaneKalkulatora["stawki"];
    for (const p of pozycjePrac) {
      const s = wybierzStawke(wiersze, { pozycja: p.klucz, woj, powiat, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa });
      stawki[p.klucz as KluczPracy] = { kwota: s.kwota, czyj: s.czyj, demo: s.demo };
    }
    const zestawy = {} as DaneKalkulatora["zestawy"];
    let schemat: string | null = null;
    for (const s of stany) {
      const z = zbudujZestaw({ kategoria: wybrany.kategoria, mocKw: wybrany.mocKw, klasa, woj, powiat, komin: s, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa, stawki: wiersze, schematy, katalog });
      schemat = z?.schemat?.nazwa ?? schemat;
      zestawy[s] = {
        osprzet: z?.bom.filter((b) => b.rodzaj === "osprzet") ?? [],
        komin: z?.bom.filter((b) => b.rodzaj === "komin") ?? [],
        zalecenia: z?.zalecenia ?? [],
        doWeryfikacji: z?.doWeryfikacji ?? ["Brak zestawu w bazie dla tego urządzenia – osprzęt dobierze instalator."],
      };
    }
    dane = {
      produkt: { slug: wybrany.slug, nazwa: `${wybrany.producent} ${wybrany.model}`, kategoria: wybrany.kategoria, kategoriaNazwa: katalog.kategoria(wybrany.kategoria)?.nazwa ?? wybrany.kategoria, mocKw: wybrany.mocKw, cena: wybrany.cenaBrutto, klasa, demo: wybrany.demo },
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

  // Kalkulator mocy: stan początkowy z adresu (link do udostępnienia, powrót z wyniku).
  const d = daneZParametrow(sp);
  const okna = pierwszy(sp.okna), wentylacja = pierwszy(sp.wentylacja);
  const poczatkowy: StanKalkulatoraMocy = {
    kod: /^\d{2}-\d{3}$/.test(kod) ? kod : "", metraz: d.metraz ? Math.round(d.metraz) : (await wspolczynnikiDoboru()).domyslne.metraz ?? 140,
    rok: d.rokBudowy, ocieplenie: d.ocieplenie, ogrzewanie: d.ogrzewanie, paliwo: d.paliwo, zuzycie: d.zuzycie ? String(d.zuzycie) : "", osoby: d.osoby ? Math.round(d.osoby) : null,
    okna: (["stare", "wymienione", "nowe"] as const).find((x) => x === okna) ?? "nie_wiem",
    wentylacja: (["grawitacyjna", "mechaniczna"] as const).find((x) => x === wentylacja) ?? "nie_wiem",
  };
  const wsp = await wspolczynnikiDoboru();
  const miejsce = poczatkowy.kod ? await sprawdzKod(poczatkowy.kod) : null;

  return (
    <>
      <NaglowekStrony
        nadtytul="Kalkulator"
        tytul="Ile mocy potrzebuje Twój dom?"
        opis="Zmieniaj dane – wynik liczy się na żywo, z zakresem i wyjaśnieniem. Bez podawania telefonu."
      />
      <Kontener className="pb-12">
        <KalkulatorMocy wsp={wsp} poczatkowy={poczatkowy} miejscePoczatkowe={miejsce} />
      </Kontener>
      <Kontener className="pb-4" >
        <h2 id="koszt" className="scroll-mt-24 border-t border-ramka pt-10 text-[clamp(1.6rem,1.1rem+1.6vw,2.25rem)]">Koszt z montażem dla wybranego urządzenia</h2>
        <p className="mt-2 max-w-2xl text-pomocniczy">Wybierz urządzenie i złóż koszt pozycja po pozycji: montaż, orurowanie, grzejniki, komin i osprzęt według schematu producenta.</p>
      </Kontener>
      <Kontener className="pb-10">
        <form method="get" action="/kalkulator#koszt" className="karta grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] lg:items-end print:hidden">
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
        {kod && !lok && <div className="mt-4"><Uwaga rodzaj="ostrzezenie">Nie mamy jeszcze tego kodu pocztowego w bazie. Bez lokalizacji nie znamy cennika, więc montaż wyceniamy po kontakcie.</Uwaga></div>}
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
