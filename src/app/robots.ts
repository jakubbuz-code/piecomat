import type { MetadataRoute } from "next";
import { adresSerwisu, czyNoindex, sciezkiPrywatne } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (czyNoindex()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: sciezkiPrywatne },
    sitemap: `${adresSerwisu}/sitemap.xml`,
  };
}
