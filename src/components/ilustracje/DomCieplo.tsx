import { marka } from "@/config/marka";

/**
 * Ilustracja strony głównej: przekrój domu ze źródłem ciepła, grzejnikami
 * i pokrętłem termostatu ze znakiem marki. Płaska, liniowa, tylko kolory marki.
 */
export function DomCieplo({ className = "" }: { className?: string }) {
  const k = marka.kolory;
  const linia = { stroke: k.granatNocy, strokeWidth: 4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const rura = { stroke: k.zar, strokeWidth: 5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  const fala = { stroke: k.plomien, strokeWidth: 3.5, strokeLinecap: "round" as const, fill: "none" };

  return (
    <svg viewBox="0 0 520 470" className={className} role="img" aria-label="Przekrój domu ze źródłem ciepła, grzejnikami i termostatem">
      {/* tło */}
      <circle cx="250" cy="250" r="205" fill={k.plomien} fillOpacity="0.1" />
      <circle cx="250" cy="250" r="205" fill="none" stroke={k.ramkaKarty} strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />

      {/* komin i dym ciepła */}
      <rect x="306" y="96" width="36" height="84" fill={k.cieplaBiel} {...linia} />
      <path d="M314 82c-6-8 6-14 0-22M334 78c-6-8 6-14 0-22" {...fala} strokeOpacity="0.7" />

      {/* dach */}
      <path d="M86 214 250 86l164 128" fill={k.cieplaBiel} {...linia} />
      <path d="M108 200 250 96l142 104z" fill={k.cieplaBiel} />
      <path d="M86 214 250 86l164 128" fill="none" {...linia} strokeWidth="6" />

      {/* ściany */}
      <rect x="112" y="196" width="276" height="222" fill="#FFFFFF" {...linia} />
      {/* strop między kondygnacjami */}
      <path d="M112 306h276" {...linia} strokeWidth="3" />
      {/* poddasze – okno */}
      <circle cx="250" cy="160" r="16" fill="#FFFFFF" {...linia} strokeWidth="3" />
      <path d="M250 144v32M234 160h32" {...linia} strokeWidth="2.5" />

      {/* piętro: okno */}
      <rect x="282" y="226" width="78" height="56" rx="6" fill={k.cieplaBiel} {...linia} strokeWidth="3" />
      <path d="M321 226v56M282 254h78" {...linia} strokeWidth="2.5" />

      {/* piętro: grzejnik */}
      <rect x="142" y="250" width="86" height="38" rx="6" fill="#FFFFFF" {...linia} strokeWidth="3" />
      <path d="M160 256v26M178 256v26M196 256v26M214 256v26" {...linia} strokeWidth="2.5" />
      <path d="M160 238c-5-6 5-10 0-16M185 238c-5-6 5-10 0-16M210 238c-5-6 5-10 0-16" {...fala} />

      {/* parter: źródło ciepła */}
      <rect x="132" y="324" width="70" height="94" rx="8" fill={k.granatNocy} />
      <rect x="146" y="350" width="42" height="42" rx="6" fill={k.cieplaBiel} fillOpacity="0.12" />
      <path d="M167 356c2 6 8 9 8 16a8 8 0 0 1-16 0c0-3 1.5-5 3.5-6.5.3 2.4 1.2 3.8 2.6 4.4-.6-4.4.4-9 1.9-13.9z" fill={k.plomien} />
      <path d="M142 336h16" stroke={k.cieplaBiel} strokeWidth="3" strokeLinecap="round" />

      {/* rury zasilania i powrotu */}
      <path d="M190 324v-14h48v-22" {...rura} />
      <path d="M202 402h60" {...rura} />
      <path d="M202 382h46v-12h14" {...rura} strokeOpacity="0.55" />

      {/* parter: grzejnik */}
      <rect x="262" y="356" width="94" height="44" rx="6" fill="#FFFFFF" {...linia} strokeWidth="3" />
      <path d="M281 363v30M300 363v30M319 363v30M338 363v30" {...linia} strokeWidth="2.5" />
      <path d="M284 344c-5-6 5-10 0-16M309 344c-5-6 5-10 0-16M334 344c-5-6 5-10 0-16" {...fala} />

      {/* grunt */}
      <path d="M58 418h394" {...linia} />
      <path d="M80 432h60M170 432h150M350 432h80" stroke={k.ramkaKarty} strokeWidth="4" strokeLinecap="round" />

      {/* pokrętło termostatu ze znakiem marki */}
      <g transform="translate(372 300)">
        <circle cx="62" cy="62" r="66" fill="#FFFFFF" stroke={k.ramkaKarty} strokeWidth="3" />
        {Array.from({ length: 13 }).map((_, i) => {
          const kat = ((135 + i * 22.5) * Math.PI) / 180;
          const r1 = 52, r2 = i % 3 === 0 ? 60 : 57;
          return <line key={i} x1={62 + r1 * Math.cos(kat)} y1={62 + r1 * Math.sin(kat)} x2={62 + r2 * Math.cos(kat)} y2={62 + r2 * Math.sin(kat)} stroke={k.granatNocy} strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />;
        })}
        <g transform="translate(18 18) scale(1.375)">
          <circle cx="32" cy="32" r="31" fill={k.granatNocy} />
          <path d="M17.86 46.14 A20 20 0 1 1 46.14 46.14" fill="none" stroke={k.plomien} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M32 18.5c1.2 4.6 4.6 7.2 6.8 10.6 1.6 2.4 2.4 4.8 2.4 7.2 0 5.3-4.1 9.2-9.2 9.2s-9.2-3.9-9.2-9.2c0-3.3 1.5-6 3.6-8.1.2 2.6 1.3 4.6 3.2 5.6-.6-5.4.6-10.6 2.4-15.3z" fill={k.plomien} />
          <path d="M32 33.2c1.5 1.9 3.4 3.4 3.4 5.9 0 1.9-1.5 3.4-3.4 3.4s-3.4-1.5-3.4-3.4c0-2.5 1.9-4 3.4-5.9z" fill={k.cieplaBiel} />
        </g>
      </g>
    </svg>
  );
}
