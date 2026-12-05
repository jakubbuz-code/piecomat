import Link from "next/link";
import { kwota } from "@/lib/format";
import { Demo, DoWeryfikacji, ListaZum, Odznaka } from "@/components/ui/Odznaka";
import type { Zestaw } from "@/lib/zestawy";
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
      <div className="border-b border-ramka p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Odznaka rodzaj="neutralna">{etykietaKlasy[z.klasa]}</Odznaka>
          {p.listaZum === "tak" && <ListaZum />}
          {p.demo && <Demo />}
        </div>
        <h3 className="mt-3 text-xl">{p.producent} {p.model}</h3>
        <p className="text-sm text-pomocniczy">Moc {p.mocKw} kW · gwarancja {p.gwarancjaLata ?? "brak danych"} {p.gwarancjaLata ? "lata" : ""}</p>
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
        <div className="space-y-2 px-5 py-4">
          <p className="flex justify-between"><span>Razem z montażem*</span><span className="font-naglowek text-lg font-extrabold">{kwota(z.suma)}</span></p>
          <p className="flex justify-between text-dotacja"><span>Szacunek dotacji</span><span className="font-semibold">{z.dotacja == null ? "do wyliczenia" : `− ${kwota(z.dotacja)}`}</span></p>
          <p className="flex justify-between border-t border-ramka pt-2"><span className="font-semibold">Do zapłaty po dotacji*</span><span className="font-naglowek text-xl font-extrabold">{z.suma != null && z.dotacja != null ? kwota(z.suma - z.dotacja) : kwota(null)}</span></p>
          <p className="text-xs text-pomocniczy">Cena montażu: {z.cennikMontazu}. Reguły dotacji czekają na uzupełnienie z dokumentów programu, dlatego nie pokazujemy kwoty.</p>
        </div>
        {z.doWeryfikacji.length > 0 && (
          <div className="px-5 py-4">
            <div className="mb-2"><DoWeryfikacji /></div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-pomocniczy">{z.doWeryfikacji.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <div className="px-5 py-4 text-sm">
          {z.schemat ? (
            <p className="flex items-start gap-2"><Ikona nazwa="dokument" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Schemat producenta: {z.schemat.nazwa}. Grafika niedostępna (brak zgody producenta), zobacz: {z.schemat.zrodlo.dokument}{z.schemat.zrodlo.strona ? `, str. ${z.schemat.zrodlo.strona}` : ""}.</span></p>
          ) : (
            <p className="text-pomocniczy">Brak zatwierdzonego schematu producenta.</p>
          )}
        </div>
      </div>
      <div className="border-t border-ramka p-5">
        <Link href={linkZapytania} className="przycisk w-full">Zamów wycenę od instalatora</Link>
        <p className="mt-2 text-center text-xs text-pomocniczy">* Szacunek. Wiążąca cena po weryfikacji instalatora.</p>
      </div>
    </article>
  );
}
