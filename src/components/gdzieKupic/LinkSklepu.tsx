"use client";

import { zdarzenie } from "@/components/porownaj/zdarzenie";

/** Link „Przejdź do sklepu” (przez /idz/[id]) ze zdarzeniem lejka klik_gdzie_kupic. Kliknięcie zapisuje też serwer. */
export function LinkSklepu({ href, slug, miejsce, className, children }: { href: string; slug?: string; miejsce: string; className?: string; children: React.ReactNode }) {
  return (
    <a href={href} rel="sponsored nofollow noopener" target="_blank" className={className} onClick={() => zdarzenie("klik_gdzie_kupic", { slug, miejsce })}>
      {children}
    </a>
  );
}
