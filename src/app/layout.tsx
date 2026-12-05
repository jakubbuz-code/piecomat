import type { Metadata, Viewport } from "next";
import "./globals.css";
import { marka } from "@/config/marka";
import { czyNoindex } from "@/lib/seo";

export const metadata: Metadata = {
  title: { default: `${marka.nazwa} – ${marka.haslo}`, template: `%s | ${marka.nazwa}` },
  description: marka.opis,
  metadataBase: new URL(`https://${marka.domena}`),
  robots: czyNoindex() ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = { themeColor: marka.kolory.granatNocy };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
