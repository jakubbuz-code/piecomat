import { connection } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { reklamaDlaSlotu } from "@/lib/reklamy/baza";
import type { IdSlotu } from "@/lib/reklamy/sloty";
import type { Kontekst } from "@/lib/reklamy/wybor";
import { Demo } from "@/components/ui/Odznaka";
import { PomiarWyswietlenia } from "./PomiarWyswietlenia";

/**
 * Slot reklamowy (15g). Bez aktywnej kampanii nic nie renderuje. Reklama zawsze oznaczona „Reklama” albo „Partner”,
 * osobny blok poza wynikiem doboru i listami – nie wpływa na dobór, ranking ani rekomendację.
 */
export async function SlotReklamowy({ slot, kontekst = {}, className = "" }: { slot: IdSlotu; kontekst?: Kontekst; className?: string }) {
  await connection();
  if (!bazaDostepna()) return null;
  let r: Awaited<ReturnType<typeof reklamaDlaSlotu>> = null;
  try { r = await reklamaDlaSlotu(db(), slot, kontekst); } catch (e) {
    console.error("Slot reklamowy:", e instanceof Error ? e.message : e);
    return null;
  }
  if (!r) return null;
  return (
    <aside aria-label={r.oznaczenie} data-slot={slot} className={`rounded-2xl border border-ramka bg-white p-3 ${className}`}>
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-pomocniczy uppercase">
        <span className="rounded-full border border-popiol bg-popiol px-2 py-0.5 normal-case">{r.oznaczenie}</span>
        <span className="normal-case">{r.reklamodawca}</span>{r.demo && <Demo />}
      </p>
      <a href={`/api/reklamy/klik/${r.id}`} target="_blank" rel="sponsored noopener noreferrer" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/reklamy/kreacja/${r.id}`} alt={r.tekstAlternatywny} width={r.szerokosc} height={r.wysokosc} loading="lazy"
          className="h-auto w-full rounded-xl object-cover" style={{ aspectRatio: `${r.szerokosc} / ${r.wysokosc}` }} />
        <span className="mt-2 block font-semibold">{r.tytul}</span>
        {r.tekst && <span className="block text-sm text-pomocniczy">{r.tekst}</span>}
      </a>
      <PomiarWyswietlenia kampaniaId={r.id} />
    </aside>
  );
}
