import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Samodzielny serwer do obrazu Docker (deploy/).
  output: "standalone",
  reactStrictMode: true,
  // Uploady przez akcje serwera (dokumenty instalatora, podglądy kampanii, zdjęcia we wnioskach) są większe niż domyślny
  // limit 1 MB. W Next 16 limit akcji serwera jest w experimental.serverActions; 20 MB = client_max_body_size w nginx.
  // Rozmiar pojedynczego pliku i tak sprawdza przygotujPlik (LIMIT_ZDJECIA / LIMIT_DOKUMENTU).
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  // Czcionki do PDF (polskie znaki) i poradniki MDX czytane z dysku w trasach serwera.
  outputFileTracingIncludes: { "/api/wycena/pdf": ["./assets/fonts/**"], "/api/porownanie/pdf": ["./assets/fonts/**"], "/poradnik": ["./assets/fonts/**", "./content/poradniki/**"], "/poradniki/**": ["./content/poradniki/**"], "/sitemap.xml": ["./content/poradniki/**"], "/api/asystent": ["./content/poradniki/**"] },
  // Adres strony (np. parametry doboru) nie wycieka do innych serwisów w nagłówku Referer.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Referrer-Policy", value: "same-origin" }] }];
  },
};

export default nextConfig;
