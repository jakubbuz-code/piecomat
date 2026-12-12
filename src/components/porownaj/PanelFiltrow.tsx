"use client";

import { useState } from "react";

/** Na telefonie filtry zwinięte pod przyciskiem „Filtry (n)”; na komputerze zawsze widoczne. */
export function PanelFiltrow({ aktywne, children }: { aktywne: number; children: React.ReactNode }) {
  const [otwarte, setOtwarte] = useState(false);
  return (
    <div>
      <button
        type="button"
        className="przycisk-drugi w-full justify-between lg:hidden"
        aria-expanded={otwarte}
        aria-controls="panel-filtrow"
        onClick={() => setOtwarte((v) => !v)}
      >
        <span>Filtry i sortowanie{aktywne > 0 && <span className="ml-2 rounded-full bg-zar px-2 py-0.5 text-xs text-white">{aktywne}</span>}</span>
        <span aria-hidden>{otwarte ? "▲" : "▼"}</span>
      </button>
      <div id="panel-filtrow" className={`${otwarte ? "mt-3 block" : "hidden"} lg:mt-0 lg:block`}>{children}</div>
    </div>
  );
}
