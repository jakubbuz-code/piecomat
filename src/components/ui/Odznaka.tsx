type Rodzaj = "dotacja" | "zum" | "partner" | "demo" | "weryfikacja" | "neutralna" | "ok" | "blad";

const style: Record<Rodzaj, string> = {
  dotacja: "bg-dotacja/10 text-dotacja border-dotacja/25",
  zum: "bg-plomien/10 text-zar border-plomien/30",
  partner: "bg-popiol text-pomocniczy border-popiol",
  demo: "bg-granat text-biel border-granat",
  weryfikacja: "bg-amber-50 text-amber-800 border-amber-200",
  neutralna: "bg-white text-pomocniczy border-popiol",
  ok: "bg-dotacja/10 text-dotacja border-dotacja/25",
  blad: "bg-red-50 text-red-700 border-red-200",
};

export function Odznaka({ rodzaj = "neutralna", children }: { rodzaj?: Rodzaj; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style[rodzaj]}`}>
      {children}
    </span>
  );
}

export const ZDotacja = () => <Odznaka rodzaj="dotacja">Z dotacją</Odznaka>;
export const ListaZum = () => <Odznaka rodzaj="zum">Lista ZUM</Odznaka>;
export const Partner = () => <Odznaka rodzaj="partner">Partner</Odznaka>;
export const Demo = () => <Odznaka rodzaj="demo">demo</Odznaka>;
export const DoWeryfikacji = () => <Odznaka rodzaj="weryfikacja">do weryfikacji</Odznaka>;
