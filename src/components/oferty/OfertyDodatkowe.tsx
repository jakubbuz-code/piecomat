import { connection } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { ofertyDoPokazania } from "@/lib/oferty/baza";
import { trescZgodyOferty } from "@/lib/oferty/reguly";
import { Demo, Partner } from "@/components/ui/Odznaka";
import { FormularzOferty } from "./FormularzOferty";

/** Oferty dodatkowe partnerów (15f) – osobny blok po wyniku doboru. Moduł wyłączony albo brak pasujących ofert = nic. */
export async function OfertyDodatkowe({ kategoria, ocieplenie, kod }: { kategoria: string; ocieplenie: string | null; kod: string }) {
  await connection();
  if (!bazaDostepna()) return null;
  const lista = await ofertyDoPokazania(db(), { kategoria, ocieplenie }).catch(() => []);
  if (!lista.length) return null;
  return (
    <section className="karta p-5" aria-labelledby="oferty-dodatkowe">
      <p id="oferty-dodatkowe" className="mb-3 text-sm font-semibold">Oferty dodatkowe partnerów</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {lista.map((o) => (
          <div key={o.id} className="rounded-2xl border border-ramka p-4">
            <p className="flex items-center gap-2"><Partner />{o.demo && <Demo />}</p>
            <p className="mt-2 font-semibold">{o.nazwa}</p>
            {o.opis && <p className="text-sm text-pomocniczy">{o.opis}</p>}
            {o.partner && <p className="mt-1 text-xs text-pomocniczy">Partner: {o.partner}</p>}
            <FormularzOferty slug={o.slug} nazwa={o.nazwa} zgoda={trescZgodyOferty(o.partner, o.nazwa)} kategoria={kategoria} kod={kod} />
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-pomocniczy">Oferty partnerów nie wpływają na dobór, wycenę, ocenę urządzeń ani rekomendację instalatora. Dane przekazujemy partnerowi tylko po zaznaczeniu zgody.</p>
    </section>
  );
}
