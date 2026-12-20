export function Kontener({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[1240px] px-5 md:px-10 ${className}`}>{children}</div>;
}

export function NaglowekStrony({ nadtytul, tytul, opis, children }: { nadtytul?: string; tytul: string; opis?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-10 pb-6 md:px-10 md:pt-16">
      {nadtytul && <p className="nadtytul mb-4">{nadtytul}</p>}
      <h1 className="tytul-magazyn text-[clamp(2.4rem,1.6rem+3vw,4.5rem)]">{tytul}</h1>
      {opis && <div className="mt-5 max-w-2xl font-naglowek text-xl leading-normal text-[#2a2f45] text-pretty">{opis}</div>}
      {children}
    </div>
  );
}

export function Uwaga({ children, rodzaj = "info" }: { children: React.ReactNode; rodzaj?: "info" | "ostrzezenie" | "dotacja" }) {
  // Nota z lewą krawędzią – jak w dokumencie technicznym. Zieleń tylko dla dotacji.
  const s = {
    info: "border-ramka border-l-granat/50 bg-white text-pomocniczy",
    ostrzezenie: "border-weryfikacja/30 border-l-weryfikacja bg-weryfikacja-tlo/60 text-weryfikacja-tekst",
    dotacja: "border-dotacja/25 border-l-dotacja bg-white text-granat",
  }[rodzaj];
  return <div className={`rounded-lg border border-l-4 px-4 py-3 text-sm ${s}`}>{children}</div>;
}

/** Główka sekcji w stylu magazynu: gruba linia, numer działu i nazwa, opcjonalnie rubryka po prawej. */
export function GlowaSekcji({ nr, dzial, rubryka, jasna = false }: { nr: string; dzial: string; rubryka?: string; jasna?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 border-t-2 pt-5 font-mono text-xs font-medium tracking-[0.1em] uppercase ${jasna ? "border-biel text-biel" : "border-granat text-granat"}`}>
      <span><span className={jasna ? "text-plomien" : "text-akcent-tekst"}>{nr}</span>&nbsp;&nbsp;{dzial}</span>
      {rubryka && <span className={jasna ? "text-biel/70" : "text-pomocniczy"}>{rubryka}</span>}
    </div>
  );
}
