import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { marka } from "@/config/marka";
import { czyNoindex } from "@/lib/seo";

export const metadata: Metadata = {
  title: { default: `${marka.nazwa} – ${marka.haslo}`, template: `%s | ${marka.nazwa}` },
  description: marka.opis,
  metadataBase: new URL(`https://${marka.domena}`),
  robots: czyNoindex() ? { index: false, follow: false } : undefined,
};

/** Typografia „Magazyn ekspertów”: Fraunces (nagłówki, kursywa w akcentach), Inter (tekst), IBM Plex Mono (liczby, etykiety). */
const fraunces = Fraunces({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-fraunces", display: "swap" });
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export const viewport: Viewport = { themeColor: marka.kolory.granatNocy };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={`${fraunces.variable} ${inter.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
