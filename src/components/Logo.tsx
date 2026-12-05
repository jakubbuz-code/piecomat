import { marka } from "@/config/marka";

type Props = { wariant?: "jasne" | "ciemne"; tylkoZnak?: boolean; className?: string };

/** Znak: płomień w pokrętle termostatu. Kolory z konfiguracji marki. */
export function Znak({ ciemne = false, className = "h-9 w-9" }: { ciemne?: boolean; className?: string }) {
  const k = marka.kolory;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill={ciemne ? k.cieplaBiel : k.granatNocy} />
      <path d="M17.86 46.14 A20 20 0 1 1 46.14 46.14" fill="none" stroke={k.plomien} strokeWidth="4.5" strokeLinecap="round" />
      <path
        d="M32 18.5c1.2 4.6 4.6 7.2 6.8 10.6 1.6 2.4 2.4 4.8 2.4 7.2 0 5.3-4.1 9.2-9.2 9.2s-9.2-3.9-9.2-9.2c0-3.3 1.5-6 3.6-8.1.2 2.6 1.3 4.6 3.2 5.6-.6-5.4.6-10.6 2.4-15.3z"
        fill={k.plomien}
      />
      <path
        d="M32 33.2c1.5 1.9 3.4 3.4 3.4 5.9 0 1.9-1.5 3.4-3.4 3.4s-3.4-1.5-3.4-3.4c0-2.5 1.9-4 3.4-5.9z"
        fill={ciemne ? k.granatNocy : k.cieplaBiel}
      />
    </svg>
  );
}

export function Logo({ wariant = "jasne", tylkoZnak = false, className = "" }: Props) {
  const ciemne = wariant === "ciemne";
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} aria-label={marka.nazwa}>
      <Znak ciemne={ciemne} />
      {!tylkoZnak && (
        <span className="font-naglowek text-[1.6rem] leading-none font-extrabold tracking-[-0.04em]">
          <span className={ciemne ? "text-biel" : "text-granat"}>{marka.czescPierwsza}</span>
          <span className={ciemne ? "text-plomien" : "text-zar"}>{marka.czescDruga}</span>
        </span>
      )}
    </span>
  );
}
