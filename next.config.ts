import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Samodzielny serwer do obrazu Docker (deploy/).
  output: "standalone",
  reactStrictMode: true,
  // Czcionki do PDF (polskie znaki) i poradniki MDX czytane z dysku w trasach serwera.
  outputFileTracingIncludes: { "/api/wycena/pdf": ["./assets/fonts/**"], "/api/porownanie/pdf": ["./assets/fonts/**"], "/poradnik": ["./assets/fonts/**", "./content/poradniki/**"], "/poradniki/**": ["./content/poradniki/**"], "/sitemap.xml": ["./content/poradniki/**"] },
  // Adres strony (np. parametry doboru) nie wycieka do innych serwisów w nagłówku Referer.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Referrer-Policy", value: "same-origin" }] }];
  },
};

export default nextConfig;
