"use client";

import Link from "next/link";
import { useRef, useState } from "react";

interface Pozycja {
  wiersz: number; akcja: "nowy" | "aktualizacja"; slug: string; dopasowanoPo: "ean" | "kod_producenta" | "slug" | null; ostrzezenia: string[];
  producent: string; model: string; kategoria: string; ean: string | null; kodProducenta: string | null; mocNominalnaKw: number | null; zrodlo: string | null; atrybuty: number; dokumenty: number;
}
interface Odpowiedz {
  ok?: boolean; blad?: string; tryb?: "podglad" | "import"; zapisano?: { utworzone: number; zaktualizowane: number };
  nowe?: Pozycja[]; aktualizowane?: Pozycja[]; bledy?: { wiersz: number; powod: string }[]; nieznaneKolumny?: string[]; kodowanie?: string; separator?: string;
}

const PO: Record<string, string> = { ean: "EAN", kod_producenta: "kod producenta", slug: "producent + model" };

function TabelaPozycji({ pozycje, aktualizacja }: { pozycje: Pozycja[]; aktualizacja?: boolean }) {
  if (!pozycje.length) return <p className="text-sm text-pomocniczy">Brak.</p>;
  return (
    <div className="karta overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead><tr className="border-b border-linia">{["Wiersz", "Producent", "Model", "Kategoria", "Moc kW", "Atrybuty", "Dokumenty", "Źródło", ...(aktualizacja ? ["Dopasowano po"] : []), "Uwagi"].map((n) => <th key={n} className="px-3 py-2">{n}</th>)}</tr></thead>
        <tbody>
          {pozycje.map((p) => (
            <tr key={p.wiersz} className="border-b border-linia align-top">
              <td className="px-3 py-2">{p.wiersz}</td>
              <td className="px-3 py-2">{p.producent}</td>
              <td className="px-3 py-2 font-semibold">{aktualizacja ? <Link className="link" href={`/panel/produkty/${p.slug}`}>{p.model}</Link> : p.model}</td>
              <td className="px-3 py-2">{p.kategoria}</td>
              <td className="px-3 py-2">{p.mocNominalnaKw ?? "brak danych"}</td>
              <td className="px-3 py-2">{p.atrybuty}</td>
              <td className="px-3 py-2">{p.dokumenty}</td>
              <td className="px-3 py-2">{p.zrodlo ? <a className="link" href={p.zrodlo} target="_blank" rel="noopener noreferrer">link</a> : "—"}</td>
              {aktualizacja && <td className="px-3 py-2">{p.dopasowanoPo ? PO[p.dopasowanoPo] : "—"}</td>}
              <td className="px-3 py-2 text-xs">{p.ostrzezenia.join(" ") || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Wgranie pliku CSV: najpierw podgląd (tryb próbny bez zapisu), potem „Importuj” z tym samym plikiem. */
export function ImportUrzadzen({ kategorie, limitMb }: { kategorie: { slug: string; nazwa: string; atrybuty: number }[]; limitMb: number }) {
  const formularz = useRef<HTMLFormElement>(null);
  const [kategoria, ustawKategorie] = useState(kategorie[0]?.slug ?? "");
  const [wynik, ustawWynik] = useState<Odpowiedz | null>(null);
  const [blad, ustawBlad] = useState<string | null>(null);
  const [trwa, ustawTrwa] = useState<"podglad" | "import" | null>(null);

  const wyslij = async (tryb: "podglad" | "import") => {
    if (!formularz.current) return;
    ustawBlad(null);
    const f = new FormData(formularz.current);
    const plik = f.get("plik");
    if (!(plik instanceof File) || plik.size === 0) { ustawBlad("Wybierz plik CSV."); return; }
    if (plik.size > limitMb * 1024 * 1024) { ustawBlad(`Plik większy niż ${limitMb} MB.`); return; }
    f.set("tryb", tryb);
    ustawTrwa(tryb);
    try {
      const r = await fetch("/api/panel/produkty/import", { method: "POST", body: f });
      const j = (await r.json().catch(() => ({}))) as Odpowiedz;
      if (!r.ok || !j.ok) { ustawBlad(j.blad ?? "Nie udało się wczytać pliku."); if (tryb === "podglad") ustawWynik(null); return; }
      ustawWynik(j);
    } catch {
      ustawBlad("Błąd połączenia. Spróbuj ponownie.");
    } finally {
      ustawTrwa(null);
    }
  };

  const doImportu = (wynik?.nowe?.length ?? 0) + (wynik?.aktualizowane?.length ?? 0);
  return (
    <div className="space-y-6">
      <div className="karta p-5">
        <h2 className="text-lg">1. Pobierz szablon</h2>
        <p className="mt-1 text-sm text-pomocniczy">Plik CSV (średnik, UTF-8) otwiera się w Excelu z polskimi znakami. Kolumny „atr:…” to parametry wybranej kategorii (np. SCOP, głośność). „Obecne urządzenia” to eksport z bazy w tym samym formacie (bez produktów demo) – popraw w Excelu i zaimportuj ponownie.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div><label className="etykieta" htmlFor="s-kat">Kategoria</label>
            <select id="s-kat" className="pole" value={kategoria} onChange={(e) => ustawKategorie(e.target.value)}>
              {kategorie.map((k) => <option key={k.slug} value={k.slug}>{k.nazwa} ({k.slug}{k.atrybuty ? `, ${k.atrybuty} atr.` : ""})</option>)}
            </select></div>
          <a className="przycisk-drugi" href={`/api/panel/produkty/szablon?kategoria=${encodeURIComponent(kategoria)}`}>Pobierz szablon CSV</a>
          <a className="przycisk-drugi" href={`/api/panel/produkty/eksport?kategoria=${encodeURIComponent(kategoria)}`}>Pobierz obecne urządzenia kategorii</a>
          <a className="link text-sm" href="/api/panel/produkty/szablon">szablon bez atrybutów (różne kategorie)</a>
        </div>
      </div>

      <form ref={formularz} className="karta p-5" onSubmit={(e) => { e.preventDefault(); void wyslij("podglad"); }}>
        <h2 className="text-lg">2. Wgraj wypełniony plik</h2>
        <div className="mt-3"><label className="etykieta" htmlFor="i-plik">Plik CSV (maks. {limitMb} MB)</label>
          <input id="i-plik" name="plik" type="file" accept=".csv,.txt,text/csv,text/plain" className="pole py-2" required onChange={() => { ustawWynik(null); ustawBlad(null); }} /></div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="submit" className="przycisk-drugi" disabled={!!trwa}>{trwa === "podglad" ? "Sprawdzanie…" : "Podgląd (bez zapisu)"}</button>
          <button type="button" className="przycisk" disabled={!!trwa || !wynik || wynik.tryb !== "podglad" || !doImportu}
            onClick={() => { if (confirm(`Zaimportować ${doImportu} pozycji? Wszystkie dostaną status „do weryfikacji”.`)) void wyslij("import"); }}>
            {trwa === "import" ? "Importowanie…" : `Importuj${wynik?.tryb === "podglad" && doImportu ? ` (${doImportu})` : ""}`}
          </button>
          {blad && <span role="alert" className="text-sm font-semibold text-red-700">{blad}</span>}
        </div>
        <p className="mt-2 text-xs text-pomocniczy">Podgląd niczego nie zapisuje. Import pomija wiersze z błędami; nowe i aktualizowane produkty dostają status „do weryfikacji” – zatwierdza je nadzór.</p>
      </form>

      {wynik && (
        <div className="space-y-5" aria-live="polite">
          {wynik.tryb === "import" && wynik.zapisano && (
            <p role="status" className="karta border-green-700 p-4 font-semibold">
              Zaimportowano: {wynik.zapisano.utworzone} nowych, {wynik.zapisano.zaktualizowane} zaktualizowanych{wynik.bledy?.length ? `, pominięto ${wynik.bledy.length} wierszy z błędami` : ""}.{" "}
              <Link className="link" href="/panel/produkty?f=weryfikacja">Przejdź do produktów do weryfikacji</Link>
            </p>
          )}
          <p className="text-sm text-pomocniczy">
            {wynik.tryb === "podglad" ? "Podgląd (nic nie zapisano)" : "Raport importu"}: nowe {wynik.nowe?.length ?? 0}, aktualizowane {wynik.aktualizowane?.length ?? 0}, błędy {wynik.bledy?.length ?? 0}. Kodowanie: {wynik.kodowanie}, separator: {wynik.separator}.
          </p>
          {!!wynik.nieznaneKolumny?.length && <p className="text-sm font-semibold text-amber-800">Pominięte nieznane kolumny: {wynik.nieznaneKolumny.join(", ")}</p>}
          <section><h3 className="text-base">Błędy ({wynik.bledy?.length ?? 0})</h3>
            {wynik.bledy?.length ? (
              <ul className="mt-2 space-y-1 text-sm">{wynik.bledy.map((b, i) => <li key={i}><strong>Wiersz {b.wiersz}:</strong> {b.powod}</li>)}</ul>
            ) : <p className="text-sm text-pomocniczy">Brak.</p>}
          </section>
          <section><h3 className="text-base">Nowe ({wynik.nowe?.length ?? 0})</h3><div className="mt-2"><TabelaPozycji pozycje={wynik.nowe ?? []} /></div></section>
          <section><h3 className="text-base">Aktualizowane ({wynik.aktualizowane?.length ?? 0})</h3><div className="mt-2"><TabelaPozycji pozycje={wynik.aktualizowane ?? []} aktualizacja /></div></section>
        </div>
      )}
    </div>
  );
}
