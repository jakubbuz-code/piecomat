"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Wynik = { dopasowane: number; doKolejki: number; wylaczone: number; bledy: number };

/** Wysyłka pliku feedu sklepu do /api/panel/gdzie-kupic/import; wynik od razu zapisany (bez podglądu – oferty nie są pieniędzmi klienta). */
export function WczytajFeed({ zrodloId, limitMb }: { zrodloId: string; limitMb: number }) {
  const router = useRouter();
  const [blad, ustawBlad] = useState<string | null>(null);
  const [wynik, ustawWynik] = useState<Wynik | null>(null);
  const [trwa, ustawTrwa] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        ustawBlad(null);
        ustawWynik(null);
        const f = new FormData(e.currentTarget);
        const plik = f.get("plik");
        if (plik instanceof File && plik.size > limitMb * 1024 * 1024) { ustawBlad(`Plik większy niż ${limitMb} MB.`); return; }
        ustawTrwa(true);
        try {
          const r = await fetch("/api/panel/gdzie-kupic/import", { method: "POST", body: f });
          const j = (await r.json().catch(() => ({}))) as Partial<Wynik> & { blad?: string };
          if (!r.ok || j.dopasowane == null) { ustawBlad(j.blad ?? "Nie udało się wczytać pliku."); return; }
          ustawWynik(j as Wynik);
          router.refresh();
        } catch {
          ustawBlad("Błąd połączenia. Spróbuj ponownie.");
        } finally {
          ustawTrwa(false);
        }
      }}
    >
      <input type="hidden" name="zrodloId" value={zrodloId} />
      <div><label className="etykieta" htmlFor="feed-plik">Plik feedu: XML (Ceneo, Google Merchant) albo CSV – maks. {limitMb} MB</label>
        <input id="feed-plik" name="plik" type="file" accept=".xml,.csv,.txt,text/xml,application/xml,text/csv" className="pole py-2" required /></div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="przycisk" disabled={trwa}>{trwa ? "Wczytywanie…" : "Wczytaj i zaktualizuj oferty"}</button>
        {blad && <span role="alert" className="text-sm font-semibold text-red-700">{blad}</span>}
      </div>
      {wynik && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Zapisano: {wynik.dopasowane} ofert dopasowanych, {wynik.doKolejki} do ręcznego dopasowania, {wynik.wylaczone} wyłączonych (zniknęły z feedu), {wynik.bledy} błędów.</p>}
    </form>
  );
}
