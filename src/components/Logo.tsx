import Image from "next/image";
import { marka } from "@/config/marka";

type Props = { wariant?: "jasne" | "ciemne"; tylkoZnak?: boolean; className?: string };

/** Znak: dom, pierścień i płomień – grafika właściciela (pliki w public/logo). `ciemne` = wersja na granatowe tło. */
export function Znak({ ciemne = false, className = "h-12 w-auto" }: { ciemne?: boolean; className?: string }) {
  return <Image src={ciemne ? "/logo/znak-ciemny.png" : "/logo/znak.png"} alt="" width={286} height={240} unoptimized className={className} />;
}

/** Logo z napisem „Piecomat.pl” – dokładnie grafika właściciela, w wersji na jasne i ciemne tło. */
export function Logo({ wariant = "jasne", tylkoZnak = false, className = "" }: Props) {
  const ciemne = wariant === "ciemne";
  if (tylkoZnak) return <span className={`inline-flex ${className}`} aria-label={marka.nazwa}><Znak ciemne={ciemne} /></span>;
  return (
    <span className={`inline-flex items-center ${className}`}>
      <Image
        src={ciemne ? "/logo/logo-ciemne.png" : "/logo/logo-jasne.png"}
        alt={marka.nazwa}
        width={826}
        height={240}
        priority
        unoptimized
        className="h-12 w-auto sm:h-14"
      />
    </span>
  );
}
