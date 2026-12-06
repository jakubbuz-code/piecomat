import { marka } from "@/config/marka";

type Props = { wariant?: "jasne" | "ciemne"; tylkoZnak?: boolean; className?: string };

const PLOMIEN =
  "M33 6C35 16 48 22 48 38C48 48.5 40.8 56 32 56C23.2 56 16 48.5 16 38C16 31 19.5 26 23.5 22C23.8 27 25.5 30.5 28.5 32.5C27 23 28.5 13.5 33 6Z";

/** Znak: płomień i włączony przełącznik. Kolory z konfiguracji marki; `ciemne` = wersja na granatowe tło. */
export function Znak({ ciemne = false, className = "h-10 w-auto" }: { ciemne?: boolean; className?: string }) {
  const k = marka.kolory;
  const linia = ciemne ? k.cieplaBiel : k.granatNocy;
  const tlo = ciemne ? k.granatNocy : "#FFFFFF";
  return (
    <svg viewBox="0 0 118 72" className={className} aria-hidden="true">
      <rect x="45.5" y="25.5" width="68" height="39" rx="19.5" fill={tlo} stroke={linia} strokeWidth="7" />
      <rect x="56" y="35.5" width="30" height="19" rx="9.5" fill={k.plomien} />
      <circle cx="94" cy="45" r="10.5" fill={linia} />
      <path transform="translate(31 37) scale(1.34) translate(-32 -31)" d={PLOMIEN} fill={linia} stroke={tlo} strokeWidth="4" paintOrder="stroke" />
      <path transform="translate(31 47) scale(.58) translate(-32 -31)" d={PLOMIEN} fill={k.plomien} />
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
          <span className="text-plomien">{marka.czescDruga}</span>
        </span>
      )}
    </span>
  );
}
