import { Naglowek, PasekDemo } from "@/components/Naglowek";
import { Stopka } from "@/components/Stopka";
import { Widzet } from "@/components/asystent/Widzet";
import { BannerCookies } from "@/components/BannerCookies";
import { Analityka } from "@/components/Analityka";

export default function UkladStrony({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#tresc" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-przycisk focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-granat focus:shadow-lg">Przejdź do treści</a>
      {process.env.DEMO_MODE === "true" && <PasekDemo />}
      <Naglowek />
      <main id="tresc" tabIndex={-1}>{children}</main>
      <Stopka />
      <Widzet />
      <BannerCookies />
      <Analityka />
    </>
  );
}
