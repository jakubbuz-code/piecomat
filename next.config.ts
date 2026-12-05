import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Samodzielny serwer do obrazu Docker (deploy/).
  output: "standalone",
  reactStrictMode: true,
  // Czcionki do PDF (polskie znaki) czytane z dysku w trasie /api/wycena/pdf.
  outputFileTracingIncludes: { "/api/wycena/pdf": ["./assets/fonts/**"] },
  // Adres strony (np. parametry doboru) nie wycieka do innych serwisów w nagłówku Referer.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Referrer-Policy", value: "same-origin" }] }];
  },
};

export default nextConfig;
