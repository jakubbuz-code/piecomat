import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { pobierzSesje } from "@/lib/sesja";
import { adresOtpauth, nowySekretTotp } from "@/lib/auth/totp";
import { tokenKonfiguracji } from "./klucz";
import { Formularz2fa } from "./Formularz";

export const metadata: Metadata = { title: "Włącz logowanie dwuskładnikowe", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Konfiguracja2fa() {
  const s = await pobierzSesje();
  if (!s) redirect("/logowanie");
  if (!s.uid) redirect(s.rola === "instalator" ? "/instalator" : "/panel"); // konta demo nie mają 2FA
  const sekret = nowySekretTotp();
  const token = await tokenKonfiguracji(s.uid, sekret);
  const grupy = sekret.match(/.{1,4}/g)!.join(" ");
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="karta w-full max-w-lg p-6 md:p-8">
        <Link href="/"><Logo /></Link>
        <h1 className="mt-6 text-2xl">Włącz logowanie dwuskładnikowe</h1>
        <p className="mt-1 text-sm text-pomocniczy">Konto {s.email} ma dostęp do panelu nadzoru, więc wymaga drugiego składnika logowania.</p>
        <ol className="mt-5 list-decimal space-y-3 pl-5 text-sm">
          <li>Otwórz aplikację uwierzytelniającą (Google Authenticator, Microsoft Authenticator, Authy, 1Password).</li>
          <li>Dodaj konto ręcznie, wpisując klucz:
            <code className="mt-2 block break-all rounded-xl bg-popiol px-3 py-2 text-base font-semibold tracking-wider text-granat">{grupy}</code>
            <span className="text-pomocniczy">Na telefonie możesz też otworzyć <a className="link" href={adresOtpauth(sekret, s.email)}>ten link</a>.</span>
          </li>
          <li>Wpisz 6-cyfrowy kod, który pokaże aplikacja.</li>
        </ol>
        <div className="mt-5"><Formularz2fa token={token} /></div>
      </div>
    </main>
  );
}
