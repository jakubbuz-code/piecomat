/**
 * Odznaki – spokojne etykiety stanu. API zgodne z wcześniejszą wersją: <Odznaka rodzaj=…>, <Demo />, <DoWeryfikacji />,
 * <Partner />, <ListaZum />, <ZDotacja />. Nowe, opcjonalne: className, tytul (podpowiedź).
 *
 * Język stanów danych (od najgłośniejszego do najcichszego): z karty producenta (zwykła liczba + przypis),
 * szacunek (≈, tekst pomocniczy), do weryfikacji (bursztyn, przerywane podkreślenie), demo (kreskowanie, nie czarna pigułka).
 */
type Rodzaj = "dotacja" | "zum" | "partner" | "demo" | "weryfikacja" | "neutralna" | "ok" | "blad";

const style: Record<Rodzaj, string> = {
  dotacja: "border-dotacja/40 bg-white text-dotacja",
  // „Pieczątka” – obrys, bez wypełnienia.
  zum: "border-granat/55 bg-transparent text-granat uppercase tracking-[0.06em] text-[0.6875rem]",
  partner: "border-ramka-pola/60 bg-white text-pomocniczy font-medium",
  // Demo: kreskowanie i przerywany obrys zamiast czarnej pigułki – oznaczenie zostaje, ale nie konkuruje z ceną.
  demo: "demo-kreskowanie border-dashed border-ramka-pola bg-white text-pomocniczy font-medium lowercase",
  weryfikacja: "border-weryfikacja/45 bg-weryfikacja-tlo text-weryfikacja-tekst",
  neutralna: "border-ramka bg-white text-pomocniczy",
  ok: "border-dotacja/40 bg-white text-dotacja",
  blad: "border-red-300 bg-red-50 text-red-800",
};

export function Odznaka({ rodzaj = "neutralna", children, className = "", tytul }: { rodzaj?: Rodzaj; children: React.ReactNode; className?: string; tytul?: string }) {
  return (
    <span
      title={tytul}
      data-odznaka={rodzaj}
      className={`inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-px text-xs leading-5 font-semibold whitespace-nowrap ${style[rodzaj]} ${className}`}
    >
      {children}
    </span>
  );
}

export const ZDotacja = () => <Odznaka rodzaj="dotacja">z dotacją</Odznaka>;
export const ListaZum = () => <Odznaka rodzaj="zum" tytul="Model na liście zielonych urządzeń i materiałów (ZUM)">Lista ZUM</Odznaka>;
/** Oznaczenie linku afiliacyjnego / płatnej widoczności. */
export const Partner = ({ children = "Partner" }: { children?: React.ReactNode } = {}) => (
  <Odznaka rodzaj="partner" tytul="Piecomat może otrzymać prowizję. Nie wpływa to na dobór ani ranking.">{children}</Odznaka>
);
/** Etykieta danych pokazowych. Do oznaczenia całej karty użyj <DemoOznaczenie> z src/components/ui/StanDanych. */
export const Demo = () => <Odznaka rodzaj="demo" tytul="Dane pokazowe (fikcyjne) – do oceny wyglądu i działania">demo</Odznaka>;

/**
 * Stan „do weryfikacji”.
 * - bez dzieci: etykieta „do weryfikacji” (zgodnie z dawnym API),
 * - z dziećmi: wartość z przerywanym bursztynowym podkreśleniem i podpowiedzią (np. <DoWeryfikacji>12 kW</DoWeryfikacji>).
 */
export function DoWeryfikacji({ children, powod }: { children?: React.ReactNode; powod?: string } = {}) {
  if (children == null) {
    return <Odznaka rodzaj="weryfikacja" tytul={powod}>do weryfikacji</Odznaka>;
  }
  return (
    <span className="do-weryfikacji" title={powod ? `Do weryfikacji: ${powod}` : "Do weryfikacji"}>
      {children}
      <span className="sr-only"> (do weryfikacji{powod ? `: ${powod}` : ""})</span>
    </span>
  );
}
