export function Kontener({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-6xl px-4 ${className}`}>{children}</div>;
}

export function NaglowekStrony({ nadtytul, tytul, opis, children }: { nadtytul?: string; tytul: string; opis?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-6 md:pt-14">
      {nadtytul && <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-pomocniczy uppercase">{nadtytul}</p>}
      <h1 className="text-3xl leading-tight md:text-5xl">{tytul}</h1>
      {opis && <div className="mt-3 max-w-2xl text-lg text-pomocniczy text-pretty">{opis}</div>}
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
