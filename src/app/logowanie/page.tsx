import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { kontaDemo } from "@/lib/sesja";
import { FormularzLogowania } from "./Formularz";

export const metadata: Metadata = { title: "Logowanie do panelu", robots: { index: false } };

export default function Logowanie() {
  const konta = process.env.DEMO_MODE === "true" ? kontaDemo.map(({ email, imie }) => ({ email, imie })) : [];
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="karta w-full max-w-md p-6 md:p-8">
        <Link href="/"><Logo /></Link>
        <h1 className="mt-6 text-2xl">Panel nadzoru i instalatora</h1>
        <p className="mt-1 text-sm text-pomocniczy">Nadzór i admin logują się z drugim składnikiem (kod z aplikacji). Konta demo go nie mają.</p>
        <div className="mt-6"><FormularzLogowania konta={konta} /></div>
      </div>
    </main>
  );
}
