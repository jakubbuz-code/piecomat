import { Naglowek, PasekDemo } from "@/components/Naglowek";
import { Stopka } from "@/components/Stopka";
import { BannerCookies } from "@/components/BannerCookies";

export default function UkladStrony({ children }: { children: React.ReactNode }) {
  return (
    <>
      {process.env.DEMO_MODE === "true" && <PasekDemo />}
      <Naglowek />
      <main id="tresc">{children}</main>
      <Stopka />
      <BannerCookies />
    </>
  );
}
