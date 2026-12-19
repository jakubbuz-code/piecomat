/** Pole zgody – zawsze domyślnie niezaznaczone (sekcja 17). */
export function Zgoda({ nazwa, children, wymagana = false, blad }: { nazwa: string; children: React.ReactNode; wymagana?: boolean; blad?: string }) {
  const id = `zgoda-${nazwa}`;
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm">
        <input id={id} name={nazwa} type="checkbox" value="tak" defaultChecked={false} className="mt-0.5 h-5 w-5 shrink-0 accent-zar" aria-describedby={blad ? `${id}-blad` : undefined} />
        <span>{children} <span className="text-pomocniczy">{wymagana ? "(wymagana)" : "(opcjonalna)"}</span></span>
      </label>
      {blad && <p id={`${id}-blad`} className="mt-1 pl-8 text-sm font-semibold text-red-700" role="alert">{blad}</p>}
    </div>
  );
}
