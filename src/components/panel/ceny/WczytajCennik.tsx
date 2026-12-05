"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Wysyłka pliku cennika do /api/panel/ceny/import i przejście do podglądu importu. */
export function WczytajCennik({ hurtowniaId, profile, dzis, limitMb }: { hurtowniaId: string; profile: { id: string; nazwa: string }[]; dzis: string; limitMb: number }) {
  const router = useRouter();
  const [blad, ustawBlad] = useState<string | null>(null);
  const [trwa, ustawTrwa] = useState(false);
  if (!profile.length) return <p className="text-sm text-pomocniczy">Najpierw dodaj profil mapowania kolumn.</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        ustawBlad(null);
        const f = new FormData(e.currentTarget);
        const plik = f.get("plik");
        if (plik instanceof File && plik.size > limitMb * 1024 * 1024) { ustawBlad(`Plik większy niż ${limitMb} MB.`); return; }
        ustawTrwa(true);
        try {
          const r = await fetch("/api/panel/ceny/import", { method: "POST", body: f });
          const j = (await r.json().catch(() => ({}))) as { id?: string; blad?: string };
          if (!r.ok || !j.id) { ustawBlad(j.blad ?? "Nie udało się wczytać pliku."); return; }
          router.push(`/panel/ceny/importy/${j.id}`);
        } catch {
          ustawBlad("Błąd połączenia. Spróbuj ponownie.");
        } finally {
          ustawTrwa(false);
        }
      }}
    >
      <input type="hidden" name="hurtowniaId" value={hurtowniaId} />
      <div className="grid gap-3 md:grid-cols-3">
        <div><label className="etykieta" htmlFor="w-profil">Profil mapowania</label>
          <select id="w-profil" name="profilId" className="pole">{profile.map((p) => <option key={p.id} value={p.id}>{p.nazwa}</option>)}</select></div>
        <div><label className="etykieta" htmlFor="w-od">Ceny obowiązują od</label><input id="w-od" name="obowiazujeOd" type="date" className="pole" defaultValue={dzis} required /></div>
        <div><label className="etykieta" htmlFor="w-plik">Plik CSV (maks. {limitMb} MB)</label><input id="w-plik" name="plik" type="file" accept=".csv,.txt,text/csv,text/plain" className="pole py-2" required /></div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="przycisk" disabled={trwa}>{trwa ? "Wczytywanie…" : "Wczytaj do podglądu"}</button>
        {blad && <span role="alert" className="text-sm font-semibold text-red-700">{blad}</span>}
      </div>
      <p className="text-xs text-pomocniczy">Wczytanie nie zapisuje cen – najpierw zobaczysz podgląd i raport (dopasowane / nowe / błędy).</p>
    </form>
  );
}
