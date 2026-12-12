import { data as dataPL, kwota } from "@/lib/format";
import type { PodsumowanieHistorii } from "@/lib/gdzieKupic/historia";
import { Demo } from "@/components/ui/Odznaka";

/**
 * Historia najniższej ceny w sklepach partnerskich: prosty wykres schodkowy (jedna seria) + min/maks i data początku.
 * Dla czytników ekranu – opis tekstowy i tabela ostatnich zapisów. Pokazujemy tylko zapisane dane.
 */
export function HistoriaCeny({ h, cenaTeraz }: { h: PodsumowanieHistorii | null; cenaTeraz: { od: number; aktualizacja: Date } | null }) {
  if (!h) {
    return (
      <p className="text-sm text-pomocniczy">
        {cenaTeraz ? <>Cena w sklepach z dnia {dataPL(cenaTeraz.aktualizacja)}: od <strong className="text-granat">{kwota(cenaTeraz.od)}</strong>. </> : null}
        Historię ceny zapisujemy od pierwszego importu ofert – pojawi się tu po kolejnych aktualizacjach.
      </p>
    );
  }
  const W = 600, H = 120, P = 8;
  const t0 = h.punkty[0].dzien.getTime(), t1 = h.punkty[h.punkty.length - 1].dzien.getTime();
  const zakres = Math.max(h.max - h.min, h.max * 0.02);
  const x = (t: number) => P + (t1 === t0 ? W - 2 * P : ((t - t0) / (t1 - t0)) * (W - 2 * P));
  const y = (c: number) => H - P - ((c - (h.min - zakres * 0.15)) / (zakres * 1.3)) * (H - 2 * P);
  let d = "";
  h.punkty.forEach((pk, i) => {
    const px = x(pk.dzien.getTime()), py = y(pk.najnizsza);
    d += i === 0 ? `M${px},${py}` : `H${px}V${py}`;
  });
  if (h.punkty.length === 1) d += `H${W - P}`;
  const ostatni = h.punkty[h.punkty.length - 1];
  const opis = `Najniższa cena w sklepach od ${dataPL(h.od)}: od ${kwota(h.min)} do ${kwota(h.max)}, ostatnio ${kwota(ostatni.najnizsza)}.`;
  return (
    <figure className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p>Ostatnio <strong>{kwota(ostatni.najnizsza)}</strong> <span className="text-pomocniczy">({dataPL(ostatni.dzien)})</span> {h.demo && <Demo />}</p>
        <p className="text-pomocniczy">od {dataPL(h.od)}: min. <strong className="text-granat">{kwota(h.min)}</strong> · maks. <strong className="text-granat">{kwota(h.max)}</strong></p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" role="img" aria-label={opis} preserveAspectRatio="none">
        <line x1={P} x2={W - P} y1={y(h.min)} y2={y(h.min)} stroke="var(--color-ramka)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="var(--color-granat)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="text-xs text-pomocniczy">
        Najniższa aktualna cena brutto wśród sklepów partnerskich w kolejnych dniach (zapis przy aktualizacji ofert). To nie jest cena „przed obniżką” w rozumieniu dyrektywy Omnibus – ceny ustalają sklepy.
      </figcaption>
    </figure>
  );
}
