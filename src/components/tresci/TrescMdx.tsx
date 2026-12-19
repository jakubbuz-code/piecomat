import Link from "next/link";
import { kotwica, type Blok, type Inline } from "@/lib/tresci/mdx";
import { Uwaga } from "@/components/ui/Sekcja";

function Wiersz({ tresc }: { tresc: Inline[] }) {
  return (
    <>
      {tresc.map((e, i) =>
        e.typ === "tekst" ? <span key={i}>{e.t}</span>
          : e.typ === "pogrubienie" ? <strong key={i} className="text-granat">{e.t}</strong>
            : e.href.startsWith("/") ? <Link key={i} href={e.href} className="link">{e.t}</Link>
              : <a key={i} href={e.href} className="link" rel="noopener noreferrer" target="_blank">{e.t}</a>,
      )}
    </>
  );
}

/** Render treści MDX poradnika: tylko bloki z białej listy, tekst zawsze escapowany przez React. */
export function TrescMdx({ bloki, className = "space-y-4" }: { bloki: Blok[]; className?: string }) {
  return (
    <div className={className}>
      {bloki.map((b, i) => {
        switch (b.typ) {
          case "naglowek": return b.poziom === 2 ? <h2 key={i} id={kotwica(b.tekst)} className="scroll-mt-24 pt-4 text-2xl">{b.tekst}</h2> : <h3 key={i} className="pt-2 text-xl">{b.tekst}</h3>;
          case "akapit": return <p key={i} className="text-pomocniczy"><Wiersz tresc={b.tresc} /></p>;
          case "lista": return <ul key={i} className="list-disc space-y-1 pl-6 text-pomocniczy">{b.elementy.map((e, j) => <li key={j}><Wiersz tresc={e} /></li>)}</ul>;
          case "uwaga": return <Uwaga key={i}>{b.tekst}</Uwaga>;
          case "wejscie": return (
            <div key={i} className="karta flex flex-wrap items-center justify-between gap-3 p-4">
              <span className="font-semibold">{b.tekst}</span>
              <Link href={b.href} className="przycisk">Przejdź do doboru</Link>
            </div>
          );
        }
      })}
    </div>
  );
}
