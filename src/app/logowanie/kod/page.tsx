import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { FormularzKodu } from "./Formularz";

export const metadata: Metadata = { title: "Kod logowania", robots: { index: false } };

export default function KodLogowania() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="karta w-full max-w-md p-6 md:p-8">
        <Link href="/"><Logo /></Link>
        <h1 className="mt-6 text-2xl">Kod z aplikacji</h1>
        <p className="mt-1 text-sm text-pomocniczy">Wpisz 6-cyfrowy kod z aplikacji uwierzytelniającej (np. Google Authenticator, Authy).</p>
        <div className="mt-6"><FormularzKodu /></div>
        <p className="mt-4 text-sm"><Link className="link" href="/logowanie">Wróć do logowania</Link></p>
      </div>
    </main>
  );
}
