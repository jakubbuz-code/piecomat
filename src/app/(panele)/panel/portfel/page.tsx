import Link from "next/link";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { salda } from "@/lib/portfel/ksiega";
import { trybDemo } from "@/lib/portfel/tryb";
import { wczytajFaktury, wczytajPortfel } from "@/lib/portfel/serwer";
import { brakiSprzedawcy, cenaZapytania, doPola, KLUCZ_FAKTUR, KLUCZ_PORTFELA, niskieSaldo, stacNaZapytanie, zlote } from "@/lib/portfel/ustawienia";
import { zapiszUstawieniaFaktur, zapiszUstawieniaPortfela } from "./akcje";

export const dynamic = "force-dynamic";

export default async function PortfelNadzor() {
  await wymagajRoli("nadzor", "admin");
  const naglowek = <TytulPanelu tytul="Portfel instalatorów i faktury" opis="Przedpłaty instalatorów, opłaty za umówione spotkania, zwroty, korekty i faktury przez KSeF (15i)." />;
  if (!bazaDostepna()) return <>{naglowek}<KomunikatDemo>Portfel wymaga bazy danych (DATABASE_URL).</KomunikatDemo></>;
  const [u, fu, s, firmy, wpisy] = await Promise.all([
    wczytajPortfel(), wczytajFaktury(), salda(db()),
    db().instalator.findMany({ orderBy: { nazwa: "asc" }, select: { id: true, nazwa: true, nip: true, aktywny: true, demo: true, cenaZapytaniaGrosze: true } }),
    db().konfiguracja.findMany({ where: { klucz: { in: [KLUCZ_PORTFELA, KLUCZ_FAKTUR] } } }),
  ]);
  const kto = (k: string) => wpisy.find((w) => w.klucz === k);
  const braki = brakiSprzedawcy(fu.sprzedawca);
  return (
    <>
      {naglowek}
      <nav className="mb-2 flex gap-2">
        <span className="rounded-full border border-granat bg-granat px-4 py-2 text-sm font-semibold text-biel">Salda i ustawienia</span>
        <Link href="/panel/portfel/faktury" className="rounded-full border border-popiol bg-white px-4 py-2 text-sm font-semibold">Faktury i KSeF</Link>
      </nav>
      <KomunikatDemo>Płatności działają wyłącznie w trybie testowym (atrapa operatora, tylko przy DEMO_MODE=true albo PLATNOSCI_TRYB=test; w innym razie doładowanie jest niedostępne). Doładowania testowe są wpisami demo – poza trybem demo nie pokrywają opłat i nie liczą się do salda poniżej. Faktury z nich mają serię TEST, a faktury trafiają do atrapy KSeF – bez połączenia z prawdziwym systemem. Sposób fakturowania doładowań (np. faktura zaliczkowa czy przy rozliczeniu) czeka na potwierdzenie księgowej.</KomunikatDemo>

      <Sekcja tytul="Salda firm" opis={`Saldo = suma wpisów księgi${trybDemo() ? " (tryb demo: z wpisami demo)" : " (bez wpisów demo)"}. Kliknij firmę, by zobaczyć historię, płatności i zrobić korektę.`}>
        <div className="karta overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-ramka text-pomocniczy">
              <tr><th className="px-4 py-3">Firma</th><th className="px-4 py-3 text-right">Saldo</th><th className="px-4 py-3">Cena za spotkanie</th><th className="px-4 py-3">Stan</th></tr>
            </thead>
            <tbody className="divide-y divide-ramka">
              {firmy.map((i) => {
                const saldo = s.get(i.id) ?? 0n;
                const cena = cenaZapytania(u, i.cenaZapytaniaGrosze);
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3"><Link className="link" href={`/panel/portfel/${i.id}`}>{i.nazwa}</Link> {i.demo && <Demo />}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${saldo < 0n ? "text-red-700" : ""}`}>{zlote(saldo)}</td>
                    <td className="px-4 py-3">{u.wlaczony ? zlote(cena) : "rozliczenia wyłączone"}{i.cenaZapytaniaGrosze != null && <span className="block text-xs text-pomocniczy">cena firmy</span>}</td>
                    <td className="px-4 py-3 space-x-1">
                      {!stacNaZapytanie(u, i.cenaZapytaniaGrosze, saldo) && <Odznaka rodzaj="blad">brak środków – pomijana w przydziale</Odznaka>}
                      {niskieSaldo(u, saldo) && <Odznaka rodzaj="weryfikacja">niskie saldo</Odznaka>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Sekcja>

      <Sekcja tytul="Rozliczenia za umówione spotkania" opis="Opłata jest pobierana automatycznie w chwili oznaczenia „spotkanie umówione” (bez modułu pomostowego: przejście w „Oględziny”); przyjęcie zapytania jest bezpłatne. Gdy klient zaprzeczy spotkaniu, nadzór zwraca opłatę. Pusta cena (ogólna i firmy) przy włączonych rozliczeniach = cena do ustalenia w umowie: przyjęcie i oznaczenie spotkania są blokowane.">
        <FormularzAkcji akcja={zapiszUstawieniaPortfela} przycisk="Zapisz ustawienia rozliczeń" className="karta space-y-4 p-5">
          <label className="flex items-center gap-3 font-semibold"><input type="checkbox" name="wlaczony" defaultChecked={u.wlaczony} className="h-5 w-5" /> Moduł portfela włączony</label>
          <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            <div><label className="etykieta" htmlFor="cena">Cena za umówione spotkanie – ogólna (zł, kwota pobierana z portfela)</label>
              <input id="cena" name="cena" inputMode="decimal" className="pole" defaultValue={doPola(u.cenaZapytaniaGrosze)} placeholder="do ustalenia w umowie" /></div>
            <div><label className="etykieta" htmlFor="prog">Próg niskiego salda (zł)</label>
              <input id="prog" name="prog" inputMode="decimal" className="pole" defaultValue={doPola(u.progNiskiegoSaldaGrosze)} placeholder="bez ostrzeżenia" /></div>
          </div>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="blokada" defaultChecked={u.blokadaUjemnegoSalda} className="mt-0.5 h-5 w-5" />
            <span><strong>Blokada ujemnego salda</strong><span className="block text-pomocniczy">Firma bez środków na opłatę nie może przyjąć zapytania i nie dostaje nowych płatnych zapytań (trafiają do kolejnej firmy).</span></span></label>
          {kto(KLUCZ_PORTFELA)?.zatwierdzil && <p className="text-xs text-pomocniczy">Ostatnia zmiana: {kto(KLUCZ_PORTFELA)!.zatwierdzil}</p>}
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul="Fakturowanie" opis="Pusta stawka VAT = fakturowanie wyłączone (do ustalenia). Dane sprzedawcy uzupełnia właściciel – bez nich faktury nie da się wysłać.">
        <FormularzAkcji akcja={zapiszUstawieniaFaktur} przycisk="Zapisz ustawienia faktur" className="karta space-y-4 p-5">
          {fu.stawkaVatProc == null && <p className="text-sm font-semibold text-amber-800">Stawka VAT: do ustalenia – faktury wyłączone.</p>}
          {braki.length > 0 && <p className="text-sm font-semibold text-amber-800">Dane sprzedawcy do uzupełnienia: {braki.join(", ")}.</p>}
          <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            <div><label className="etykieta" htmlFor="vat">Stawka VAT (%)</label><input id="vat" name="vat" inputMode="numeric" className="pole" defaultValue={fu.stawkaVatProc ?? ""} placeholder="do ustalenia w umowie" /></div>
            <div><label className="etykieta" htmlFor="nazwa">Sprzedawca – nazwa</label><input id="nazwa" name="nazwa" className="pole" defaultValue={fu.sprzedawca.nazwa} /></div>
            <div><label className="etykieta" htmlFor="nip">Sprzedawca – NIP</label><input id="nip" name="nip" className="pole" defaultValue={fu.sprzedawca.nip} /></div>
            <div><label className="etykieta" htmlFor="adres">Sprzedawca – adres</label><input id="adres" name="adres" className="pole" defaultValue={fu.sprzedawca.adres} /></div>
            <div><label className="etykieta" htmlFor="rachunek">Rachunek bankowy</label><input id="rachunek" name="rachunek" className="pole" defaultValue={fu.sprzedawca.rachunek} /></div>
          </div>
          {kto(KLUCZ_FAKTUR)?.zatwierdzil && <p className="text-xs text-pomocniczy">Ostatnia zmiana: {kto(KLUCZ_FAKTUR)!.zatwierdzil}</p>}
        </FormularzAkcji>
      </Sekcja>
    </>
  );
}
