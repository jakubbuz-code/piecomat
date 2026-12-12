/** Miejsce do uzupełnienia przez właściciela – widoczne, żeby nikt nie wziął go za gotową treść. */
export function DoUzupelnienia({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg border border-dashed border-amber-300 bg-amber-50 px-2 py-0.5 text-sm text-amber-900 [box-decoration-break:clone]">
      <span className="font-semibold whitespace-nowrap">do uzupełnienia:</span> {children}
    </span>
  );
}
