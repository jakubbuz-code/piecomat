import Link from "next/link";
import { BRAK_DANYCH, kwota, lata } from "@/lib/format";
import { Demo, DoWeryfikacji, ListaZum, Odznaka } from "@/components/ui/Odznaka";
import type { Zestaw } from "@/lib/zestawy";
import { etykietaDotacji } from "@/lib/dotacje/reguly";
import { etykietaKlasy } from "@/lib/zestawy";
import { Ikona } from "@/components/ui/Ikona";

const grupy: { rodzaj: string; tytul: string }[] = [
  { rodzaj: "urzadzenie", tytul: "Urządzenie" },
  { rodzaj: "osprzet", tytul: "Osprzęt wg schematu producenta" },
  { rodzaj: "komin", tytul: "Elementy kominowe wymagane przez producenta" },
  { rodzaj: "montaz", tytul: "Montaż" },
];

export function KartaZestawu({ z, linkZapytania }: { z: Zestaw; linkZapytania: string }) {
  const p = z.produkt;
  return (
    <article className="karta overflow-hidden">
      <div className="border-b border-ramka p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Odznaka rodzaj="neutralna">Wersja: {etykietaKlasy[z.klasa]}</Odznaka>
          {p.listaZum === "tak" && <ListaZum />}
          {(p.demo || z.bom.some((b) => b.demo && b.cena != null)) && <Demo />}
        </div>
        <h3 className="mt-3 text-2xl leading-tight tracking-[-0.03em] md:text-[1.7rem]">{p.producent} {p.model}</h3>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-biel px-3 py-1 font-semibold">Moc {p.mocKw} kW</span>
          <span className="rounded-full bg-biel px-3 py-1 font-semibold">Gwarancja {p.gwarancjaLata != null ? lata(p.gwarancjaLata) : BRAK_DANYCH}</span>
        </div>
        <p className="mt-4 flex items-baseline justify-between gap-3 border-t border-ramka pt-4">
          <span className="text-sm font-semibold text-pomocniczy">Razem z montażem</span>
          <span className="font-naglowek text-3xl leading-none font-extrabold tracking-[-0.03em] text-right sm:whitespace-nowrap">{z.suma != null ? `od ${kwota(z.suma)}*` : kwota(null)}</span>
        </p>
      </div>
      <div className="divide-y divide-ramka">
        {grupy.map((g) => {
          const poz = z.bom.filter((b) => b.rodzaj === g.rodzaj);
          if (!poz.length) return null;
          return (
            <div key={g.rodzaj} className="px-5 py-4">
              <p className="mb-2 text-xs font-semibold tracking-wide text-pomocniczy uppercase">{g.tytul}</p>
              <ul className="space-y-1.5">
                {poz.map((b, i) => (
                  <li key={i} className="flex items-start justify-between gap-4 text-sm">
                    <span>{b.nazwa}{b.ilosc > 1 && <span className="text-pomocniczy"> × {b.ilosc}</span>}{b.uwaga && <span className="block text-xs text-pomocniczy">{b.uwaga}</span>}</span>
                    <span className="shrink-0 font-semibold whitespace-nowrap">{kwota(b.cena == null ? null : b.cena * b.ilosc)}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {z.zalecenia.length > 0 && (
          <div className="bg-biel/60 px-5 py-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-pomocniczy uppercase">Zalecane przez producenta (do zaznaczenia w kalkulatorze)</p>
            {z.zalecenia.map((b, i) => (
              <p key={i} className="flex justify-between text-sm"><span>{b.nazwa}</span><span>+ {kwota(b.cena)}</span></p>
            ))}
          </div>
        )}
        <div className="p-4">
          <div className="rounded-[18px] border border-ramka bg-biel p-4 md:p-5">
            <p className="flex items-baseline justify-between gap-3"><span>Razem z montażem</span><span className="font-naglowek text-xl font-extrabold whitespace-nowrap">{z.suma != null ? `od ${kwota(z.suma)}*` : kwota(null)}</span></p>
            <p className="mt-2 flex items-baseline justify-between gap-3 text-dotacja"><span>Szacunek dotacji</span><span className="font-semibold whitespace-nowrap">{z.dotacja == null ? etykietaDotacji(z.szacunekDotacji) : `− ${kwota(z.dotacja)}`}{z.szacunekDotacji.demo && <> <Demo /></>}</span></p>
            <div className="mt-4 border-t border-ramka pt-4">
              <p className="text-sm font-semibold tracking-wide text-pomocniczy uppercase">Do zapłaty po dotacji*</p>
              {z.suma != null && (z.dotacja != null || z.szacunekDotacji.status === "niekwalifikowane") ? (
                <p className="mt-1 font-naglowek text-4xl leading-none font-extrabold tracking-[-0.03em]">{kwota(z.suma - (z.dotacja ?? 0))}</p>
              ) : (
                <p className="mt-1 font-naglowek text-2xl leading-tight font-extrabold tracking-[-0.02em]">{kwota(null)}</p>
              )}
            </div>
          </div>
          <p className="mt-3 px-1 text-xs text-pomocniczy">Cena montażu: {z.cennikMontazu}. Dotacja: {z.szacunekDotacji.powod}.</p>
        </div>
        {z.kominDoSprawdzenia.length > 0 && (
          <div className="px-5 py-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-pomocniczy uppercase">Wymagania kominowe producenta – instalator sprawdzi</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-pomocniczy">{z.kominDoSprawdzenia.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        {z.doWeryfikacji.length > 0 && (
          <div className="px-5 py-4">
            <div className="mb-2"><DoWeryfikacji /></div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-pomocniczy">{z.doWeryfikacji.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <div className="px-5 py-4 text-sm">
          {z.schemat ? (
            <p className="flex items-start gap-2"><Ikona nazwa="dokument" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Schemat producenta: {z.schemat.nazwa}{z.schemat.demo && <> <Demo /></>}. {z.schemat.zrodlo.licencja === "zielony" ? "Zobacz" : "Grafika niedostępna (brak zgody producenta), zobacz"}:{" "}
                {z.schemat.zrodlo.url ? <a className="link" href={z.schemat.zrodlo.url} target="_blank" rel="noopener noreferrer">{z.schemat.zrodlo.dokument}</a> : z.schemat.zrodlo.dokument}{z.schemat.zrodlo.strona ? `, str. ${z.schemat.zrodlo.strona}` : ""}.</span></p>
          ) : (
            <p className="text-pomocniczy">Brak zatwierdzonego schematu producenta dla tego układu – zestaw przygotuje instalator.</p>
          )}
        </div>
      </div>
      <div className="border-t border-ramka p-5">
        {/* Drugorzędny: główny (pomarańczowy) przycisk wyniku to „Umów bezpłatne oględziny” w kolumnie „Co dalej?”. */}
        <Link href={linkZapytania} className="przycisk-drugi min-h-12 w-full text-base">Zamów wycenę od instalatora <Ikona nazwa="strzalka" /></Link>
        <p className="mt-2 text-center text-xs text-pomocniczy">* Szacunek. Wiążąca cena po weryfikacji instalatora.</p>
      </div>
    </article>
  );
}
