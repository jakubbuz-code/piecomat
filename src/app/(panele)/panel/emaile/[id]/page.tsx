import Link from "next/link";
import { notFound } from "next/navigation";
import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka } from "@/components/ui/Odznaka";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { maskujTokeny } from "@/lib/email/szablony";

export const dynamic = "force-dynamic";

export default async function PodgladEmaila({ params }: { params: Promise<{ id: string }> }) {
  await wymagajRoli("nadzor", "admin");
  const { id } = await params;
  const w = bazaDostepna() ? await db().wiadomoscEmail.findUnique({ where: { id } }) : null;
  if (!w) notFound();
  const zal = (w.zalaczniki ?? []) as { nazwa: string; sciezka: string | null; uwaga?: string }[];
  return (
    <>
      <Link href="/panel/emaile" className="link text-sm">← Skrzynka nadawcza</Link>
      <div className="mt-3"><TytulPanelu tytul={w.temat} opis={`${dataGodzina(w.utworzono)} · do: ${w.do} · szablon: ${w.szablon}`} akcje={<Odznaka rodzaj={w.status === "ATRAPA" ? "demo" : w.status === "BLAD" ? "blad" : "ok"}>{w.status === "ATRAPA" ? "atrapa – nie wysłano" : w.status.toLowerCase()}</Odznaka>} /></div>
      <section className="karta p-5">
        {/* Treść jako tekst (bez HTML) – React ją escapuje. Linki z tokenami zamaskowane (także we wpisach sprzed maskowania przy zapisie). */}
        <pre className="font-sans text-sm break-words whitespace-pre-wrap">{maskujTokeny(w.tresc)}</pre>
        {zal.length > 0 && (
          <div className="mt-4 border-t border-ramka pt-3 text-sm">
            <p className="font-semibold">Załączniki</p>
            <ul className="mt-1 list-disc pl-5">{zal.map((z, i) => <li key={i}>{z.nazwa}{z.uwaga ? ` – ${z.uwaga}` : ""}</li>)}</ul>
          </div>
        )}
        <p className="mt-4 text-xs text-pomocniczy">Dostawca: {w.dostawca}. Odpowiedź: {w.odpowiedz ?? "—"}</p>
      </section>
    </>
  );
}
