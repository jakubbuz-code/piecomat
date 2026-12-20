import type { MetadataRoute } from "next";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { poradniki } from "@/lib/tresci/poradniki";
import { adresSerwisu, czyNoindex } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Wyłącznie strony publiczne. Bez paneli, logowania, strefy klienta, zapytań i wyników z parametrami. */
const statyczne = [
  "",
  "/dobor",
  "/kalkulator",
  "/dotacje",
  "/nie-wiem",
  "/porownaj",
  "/porownaj/zrodla-ciepla",
  "/poradniki",
  "/poradnik",
  "/faq",
  "/asystent",
  "/sprawdz-oferte",
  "/o-nas",
  "/redakcja",
  "/dla-gmin",
  "/jak-zarabiamy",
  "/numer",
  "/dla-instalatorow",
  "/dla-instalatorow/rejestracja",
  "/polityka-prywatnosci",
  "/regulamin",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (czyNoindex()) return [];
  const { kategorie, produkty } = await pobierzKatalog();
  const sciezki = [
    ...statyczne,
    ...kategorie.map((k) => `/porownaj/${k.slug}`),
    ...poradniki.map((p) => `/poradniki/${p.slug}`),
    // Produkty z danymi demo są oznaczone jako noindex na swojej stronie, więc nie trafiają do sitemap.
    ...produkty.filter((p) => !p.demo).map((p) => `/produkty/${p.slug}`),
  ];
  return sciezki.map((s) => ({ url: `${adresSerwisu}${s}` }));
}
