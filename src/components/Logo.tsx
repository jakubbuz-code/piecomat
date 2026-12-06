import { marka } from "@/config/marka";

type Props = { wariant?: "jasne" | "ciemne"; tylkoZnak?: boolean; className?: string };

const PLOMIEN =
  "M33 6C35 16 48 22 48 38C48 48.5 40.8 56 32 56C23.2 56 16 48.5 16 38C16 31 19.5 26 23.5 22C23.8 27 25.5 30.5 28.5 32.5C27 23 28.5 13.5 33 6Z";
const GWIAZDKA = "M0 -8C1 -2.5 2.5 -1 8 0C2.5 1 1 2.5 0 8C-1 2.5 -2.5 1 -8 0C-2.5 -1 -1 -2.5 0 -8Z";
const ZIELEN = "#1FA067";
const ZLOTO = "#FBA91A";
const PLOMIEN_JASNY = "#FDBA74";

/** Znak: dom, pierścień oszczędności i płomień. `ciemne` = wersja na granatowe tło. */
export function Znak({ ciemne = false, className = "h-11 w-auto" }: { ciemne?: boolean; className?: string }) {
  const k = marka.kolory;
  const linia = ciemne ? k.cieplaBiel : k.granatNocy;
  const tlo = ciemne ? k.granatNocy : k.cieplaBiel;
  return (
    <svg viewBox="0 0 104 88" className={className} aria-hidden="true">
      <rect x="20" y="9" width="10" height="16" fill={linia} />
      <path d="M4 42L51 5L74 23" fill="none" stroke={linia} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 46V76A6 6 0 0 0 22 82H44" fill="none" stroke={linia} strokeWidth="6" strokeLinecap="round" />
      <circle cx="68" cy="56" r="32" fill={tlo} />
      <circle cx="68" cy="56" r="26" fill="none" stroke={ZIELEN} strokeWidth="7.5" strokeDasharray="118 200" transform="rotate(8 68 56)" />
      <circle cx="68" cy="56" r="26" fill="none" stroke={k.plomien} strokeWidth="7.5" strokeDasharray="30 200" transform="rotate(-80 68 56)" />
      <path transform="translate(68 56) scale(.78) translate(-32 -31)" d={PLOMIEN} fill={k.plomien} />
      <path transform="translate(68 62.5) scale(.48) translate(-32 -31)" d={PLOMIEN} fill={PLOMIEN_JASNY} />
      <path transform="translate(68 67.5) scale(.24) translate(-32 -31)" d={PLOMIEN} fill={tlo} />
      <path d={GWIAZDKA} transform="translate(91 28) scale(1.15)" fill={ZLOTO} />
      <path d={GWIAZDKA} transform="translate(98 17) scale(.55)" fill={ZLOTO} />
    </svg>
  );
}

export function Logo({ wariant = "jasne", tylkoZnak = false, className = "" }: Props) {
  const ciemne = wariant === "ciemne";
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label={marka.nazwa}>
      <Znak ciemne={ciemne} />
      {!tylkoZnak && (
        <span className="font-naglowek text-[1.6rem] leading-none font-extrabold tracking-[-0.04em]">
          <span className={ciemne ? "text-biel" : "text-granat"}>{marka.czescPierwsza}</span>
          <span className="text-plomien">{marka.czescDruga}</span>
          <span style={{ color: ZIELEN }}>.</span>
          <span className="text-plomien">pl</span>
        </span>
      )}
    </span>
  );
}
