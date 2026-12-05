export function Kontener({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-6xl px-4 ${className}`}>{children}</div>;
}

export function NaglowekStrony({ nadtytul, tytul, opis, children }: { nadtytul?: string; tytul: string; opis?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-6 md:pt-14">
      {nadtytul && <p className="mb-2 text-sm font-semibold tracking-wide text-zar uppercase">{nadtytul}</p>}
      <h1 className="text-3xl leading-tight md:text-5xl">{tytul}</h1>
      {opis && <div className="mt-3 max-w-2xl text-lg text-pomocniczy">{opis}</div>}
      {children}
    </div>
  );
}

export function Uwaga({ children, rodzaj = "info" }: { children: React.ReactNode; rodzaj?: "info" | "ostrzezenie" | "dotacja" }) {
  const s = { info: "border-popiol bg-white text-pomocniczy", ostrzezenie: "border-amber-200 bg-amber-50 text-amber-900", dotacja: "border-dotacja/25 bg-dotacja/5 text-dotacja" }[rodzaj];
  return <div className={`rounded-2xl border px-4 py-3 text-sm ${s}`}>{children}</div>;
}
