import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Czcionki do PDF (polskie znaki) czytane z dysku w trasie /api/wycena/pdf.
  outputFileTracingIncludes: { "/api/wycena/pdf": ["./assets/fonts/**"] },
};

export default nextConfig;
