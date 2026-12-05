import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { bazaDostepna, db } from "@/lib/db";
import { formatTokenu, skrotTokenu, stanTokenu } from "@/lib/auth/tokeny";
import { FormularzAktywacji } from "./Formularz";

export const metadata: Metadata = { title: "Aktywacja konta", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function Aktywacja({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = bazaDostepna() && formatTokenu(token)
    ? await db().tokenJednorazowy.findUnique({ where: { skrot: skrotTokenu(token) }, include: { uzytkownik: { select: { email: true, instalator: { select: { nazwa: true, statusKonta: true } } } } } })
    : null;
  const stan = stanTokenu(t);
  // Tylko aktywna firma (konto bez firmy – np. nadzór – bez tego warunku).
  const aktywnaFirma = !t?.uzytkownik.instalator || t.uzytkownik.instalator.statusKonta === "AKTYWNY";
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="karta w-full max-w-md p-6 md:p-8">
        <Link href="/"><Logo /></Link>
        <h1 className="mt-6 text-2xl">{t?.cel === "haslo" ? "Zmiana hasła" : "Aktywacja konta"}</h1>
        {stan === "ok" && t && aktywnaFirma ? (
          <>
            <p className="mt-1 text-sm text-pomocniczy">{t.uzytkownik.instalator?.nazwa ?? "Konto"} · {t.uzytkownik.email}. {t.cel === "haslo" ? "Ustaw nowe hasło do panelu instalatora." : "Ustaw hasło do panelu instalatora."}</p>
            <div className="mt-6"><FormularzAktywacji token={token} email={t.uzytkownik.email} /></div>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
            {stan === "wygasl" ? "Link wygasł. Napisz do nas – nadzór wyśle nowy." : "Link był już użyty albo jest nieprawidłowy."}{" "}
            <Link href="/logowanie" className="link">Przejdź do logowania</Link>
          </p>
        )}
      </div>
    </main>
  );
}
