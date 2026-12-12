import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { breadcrumbJsonLd } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { FormularzOferty } from "./Formularz";

export const metadata: Metadata = {
  title: "Sprawdź ofertę instalatora przed podpisaniem umowy",
  description: "Wpisz moc, model, cenę i zakres oferty na pompę ciepła lub kocioł – dostaniesz listę kontrolną i pytania do instalatora. Bez oceniania cen, których nie znamy.",
  alternates: { canonical: "/sprawdz-oferte" },
};

export const dynamic = "force-dynamic";

export default function SprawdzOferte() {
  return (
    <>
      <JsonLd dane={breadcrumbJsonLd([{ nazwa: "Strona główna", url: "/" }, { nazwa: "Sprawdź ofertę instalatora" }])} />
      <NaglowekStrony
        nadtytul="Sprawdź, zanim podpiszesz"
        tytul="Sprawdź ofertę instalatora"
        opis="Wpisz, co jest w ofercie. Pokażemy, czego brakuje, co warto doprecyzować i jakie pytania zadać wykonawcy. Nie oceniamy cen, których nie znamy – wtedy piszemy „do weryfikacji”."
      />
      <Kontener className="pb-12">
        <FormularzOferty />
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Uwaga>Lista kontrolna to pomoc, a nie ekspertyza ani ocena firmy. Wiążące są dokumentacja producenta i umowa z wykonawcą. Decyzję o dotacji podejmuje fundusz.</Uwaga>
          <Uwaga>Więcej o tym, co powinno być w ofercie: <Link href="/poradniki/jak-czytac-oferte-instalatora" className="link">Jak czytać ofertę instalatora</Link> i <Link href="/faq#co-powinno-byc-w-ofercie" className="link">FAQ</Link>.</Uwaga>
        </div>
      </Kontener>
    </>
  );
}
