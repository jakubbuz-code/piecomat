import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SlotReklamowy } from "@/components/reklamy/SlotReklamowy";
import { notFound } from "next/navigation";
import { Kontener, Uwaga } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { poradnik, poradniki } from "@/lib/tresci/poradniki";
import { JsonLd } from "@/components/JsonLd";
import { artykulJsonLd, breadcrumbJsonLd } from "@/lib/seo";
import { TrescMdx } from "@/components/tresci/TrescMdx";

export function generateStaticParams() {
  return poradniki.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = poradnik(slug);
  return p ? { title: p.tytul, description: p.metaOpis, alternates: { canonical: `/poradniki/${p.slug}` }, openGraph: { type: "article", title: p.tytul, description: p.metaOpis } } : {};
}

export default async function StronaPoradnika({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = poradnik(slug);
  if (!p) notFound();
  const sciezka = `/poradniki/${p.slug}`;
  return (
    <Kontener className="max-w-3xl py-10 md:py-14">
      <JsonLd dane={artykulJsonLd({ tytul: p.tytul, opis: p.opis, sciezka, aktualizacja: p.aktualizacja })} />
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "Poradniki", url: "/poradniki" }, { nazwa: p.tytul }])} />
      <p className="mb-4 text-sm"><Link href="/poradniki" className="link">Wszystkie poradniki</Link></p>
      <div className="flex flex-wrap items-center gap-2">{p.status !== "zaakceptowany" && <Odznaka rodzaj="weryfikacja">{p.status}</Odznaka>}<span className="text-xs text-pomocniczy">Data aktualizacji: {p.aktualizacja} · <Link href="/redakcja" className="link">Redakcja Piecomat</Link></span></div>
      <h1 className="mt-3 text-3xl leading-tight md:text-5xl">{p.tytul}</h1>
      <p className="mt-3 text-lg text-pomocniczy">{p.opis}</p>

      <div className="mt-8"><TrescMdx bloki={p.bloki} /></div>
      {p.pdf && <p className="mt-6 text-sm text-pomocniczy">Wolisz PDF? <Link href="/poradnik" className="link">Wyślemy poradnik na Twój e-mail</Link>.</p>}

      {/* Slot partnera: „wyróżnienie w poradniku” (sekcja 15g). Slot bez zatwierdzonej kampanii jest niewidoczny. Reklama zawsze oznaczona „Partner”. */}
      <Suspense fallback={null}><SlotReklamowy slot="poradnik-wyroznienie" className="mt-10" /></Suspense>

      <div className="karta mt-10 p-6">
        <h2 className="text-xl">Przejdź do doboru</h2>
        <p className="mt-2 text-pomocniczy">Odpowiedz na kilka prostych pytań, a pokażemy zestaw i koszt z montażem.</p>
        <Link href={p.cta.href} className="przycisk mt-4">{p.cta.tekst}</Link>
      </div>
      <div className="mt-6"><Uwaga>Szkic do akceptacji. Każda liczba w poradniku ma link do oficjalnego źródła w tym samym akapicie, a data sprawdzenia źródeł to data aktualizacji. Wiążące dane podaje producent, instalator i dokumenty programu.</Uwaga></div>
    </Kontener>
  );
}
