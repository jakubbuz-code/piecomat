/**
 * Rysunki techniczne urządzeń (styl „Magazyn ekspertów”). Poglądowe – bez wymiarów i parametrów;
 * wymiary zawsze „wg karty producenta”.
 */

/** Rys. 1 – jednostka zewnętrzna pompy ciepła powietrze–woda (monoblok). */
export function RysunekPompyMonoblok({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 560 300" width="100%" role="img" aria-label="Rysunek techniczny jednostki zewnętrznej pompy ciepła powietrze–woda">
          <defs>
            <pattern id="hh1" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="#1B2A4A" strokeWidth=".8" /></pattern>
            <marker id="ar1" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" fill="#1B2A4A" /></marker>
          </defs>
          <g fill="none" stroke="#1B2A4A" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
            <rect className="rysunek-kreska" pathLength={1} x="60" y="40" width="380" height="200" rx="4" />
            <rect x="68" y="48" width="364" height="184" rx="2" strokeWidth=".7" />
            <circle className="rysunek-kreska" pathLength={1} cx="196" cy="140" r="80" />
            <circle cx="196" cy="140" r="68" strokeWidth=".8" />
            <circle cx="196" cy="140" r="54" strokeWidth=".8" />
            <circle cx="196" cy="140" r="40" strokeWidth=".8" />
            <circle cx="196" cy="140" r="26" strokeWidth=".8" />
            <circle cx="196" cy="140" r="10" />
            <path d="M116 140 H276 M196 60 V220 M139.4 83.4 L252.6 196.6 M139.4 196.6 L252.6 83.4" strokeWidth=".7" />
            <path d="M196 140 C 206 112, 226 104, 236 112 M196 140 C 168 150, 160 172, 168 182 M196 140 C 198 160, 220 176, 232 170" strokeWidth="1.1" />
            <line x1="300" y1="48" x2="300" y2="232" strokeWidth=".7" />
            <path d="M320 64 H416 M320 76 H416 M320 88 H416 M320 100 H416 M320 112 H416 M320 124 H416 M320 136 H416 M320 148 H416 M320 160 H416 M320 172 H416" strokeWidth=".7" />
            <rect x="320" y="192" width="54" height="24" strokeWidth=".9" />
            <path d="M326 200 H362 M326 208 H352" strokeWidth=".6" />
            <rect x="92" y="240" width="44" height="12" />
            <rect x="364" y="240" width="44" height="12" />
            <path d="M440 178 H488 V252 M440 198 H476 V252" />
            <circle cx="476" cy="226" r="4" strokeWidth=".9" />
            <circle cx="488" cy="214" r="4" strokeWidth=".9" />
            <line x1="26" y1="252" x2="524" y2="252" />
          </g>
          <rect x="26" y="252" width="498" height="12" fill="url(#hh1)" opacity=".55" />
          <g stroke="#1B2A4A" strokeWidth=".8" fill="none">
            <path d="M60 280 H440" markerStart="url(#ar1)" markerEnd="url(#ar1)" />
            <path d="M60 256 V290 M440 256 V290" strokeDasharray="3 3" />
            <path d="M36 40 V240" markerStart="url(#ar1)" markerEnd="url(#ar1)" />
            <path d="M30 40 H56 M30 240 H56" strokeDasharray="3 3" />
          </g>
          <g fontFamily="IBM Plex Mono, monospace" fontSize="11" fill="#1B2A4A">
            <rect x="242" y="272" width="16" height="16" fill="var(--color-biel)" /><text x="250" y="284" textAnchor="middle">A</text>
            <rect x="28" y="132" width="16" height="16" fill="var(--color-biel)" /><text x="36" y="144" textAnchor="middle">B</text>
          </g>
          <g stroke="#1B2A4A" strokeWidth=".8" fill="none">
            <path d="M246 88 L300 22 H512" />
            <path d="M392 112 L512 60" />
            <path d="M488 190 L512 130" />
            <path d="M386 246 L512 196" />
          </g>
          <g fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="#14182B">
            <circle cx="512" cy="22" r="9" fill="var(--color-biel)" stroke="#14182B" /><text x="512" y="26" textAnchor="middle">1</text>
            <circle cx="512" cy="60" r="9" fill="var(--color-biel)" stroke="#14182B" /><text x="512" y="64" textAnchor="middle">2</text>
            <circle cx="512" cy="130" r="9" fill="#F97316" stroke="#F97316" /><text x="512" y="134" textAnchor="middle">3</text>
            <circle cx="512" cy="196" r="9" fill="var(--color-biel)" stroke="#14182B" /><text x="512" y="200" textAnchor="middle">4</text>
          </g>
        </svg>
  );
}

export type KluczRysunku = "pompa" | "gruntowa" | "pellet" | "drewno" | "gaz";

/** Pompa ciepła powietrze–woda */
function Rys_pompa({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className}  viewBox="0 0 160 120" width="100%"><g fill="none" stroke="#1B2A4A" strokeWidth="1.2" strokeLinejoin="round"><rect x="16" y="22" width="128" height="72" rx="2" /><circle cx="58" cy="58" r="28" /><circle cx="58" cy="58" r="20" strokeWidth=".7" /><circle cx="58" cy="58" r="12" strokeWidth=".7" /><circle cx="58" cy="58" r="4" /><path d="M30 58 H86 M58 30 V86" strokeWidth=".6" /><line x1="96" y1="26" x2="96" y2="90" strokeWidth=".7" /><path d="M104 34 H136 M104 42 H136 M104 50 H136 M104 58 H136 M104 66 H136 M104 74 H136" strokeWidth=".7" /><path d="M30 94 V102 H46 V94 M114 94 V102 H130 V94" /><line x1="4" y1="102" x2="156" y2="102" strokeWidth=".9" /></g><path d="M8 106 l-4 6 M18 106 l-4 6 M28 106 l-4 6 M38 106 l-4 6 M48 106 l-4 6 M58 106 l-4 6 M68 106 l-4 6 M78 106 l-4 6 M88 106 l-4 6 M98 106 l-4 6 M108 106 l-4 6 M118 106 l-4 6 M128 106 l-4 6 M138 106 l-4 6 M148 106 l-4 6" stroke="#1B2A4A" strokeWidth=".6" /></svg>
  );
}

/** Pompa ciepła gruntowa */
function Rys_gruntowa({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className}  viewBox="0 0 160 120" width="100%"><defs><pattern id="hh2" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#1B2A4A" strokeWidth=".5" /></pattern></defs><rect x="0" y="52" width="160" height="68" fill="url(#hh2)" opacity=".45" /><g fill="none" stroke="#1B2A4A" strokeWidth="1.2" strokeLinejoin="round"><line x1="0" y1="52" x2="160" y2="52" /><rect x="18" y="8" width="38" height="40" rx="2" /><rect x="25" y="15" width="24" height="7" strokeWidth=".7" /><circle cx="37" cy="34" r="6" strokeWidth=".7" /><path d="M56 20 H92 V106 a6 6 0 0 0 12 0 V28 H56" fill="var(--color-biel)" /><path d="M104 20 H122 V106 a6 6 0 0 0 12 0 V28 H104" strokeDasharray="3 2.5" strokeWidth=".9" /></g><text x="140" y="70" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#1B2A4A">sonda</text></svg>
  );
}

/** Kocioł na pellet */
function Rys_pellet({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className}  viewBox="0 0 160 120" width="100%"><g fill="none" stroke="#1B2A4A" strokeWidth="1.2" strokeLinejoin="round"><path d="M48 30 V12 a6 6 0 0 1 6 -6 H70"  /><path d="M58 30 V16 H70" /><rect x="28" y="30" width="58" height="72" rx="2" /><rect x="38" y="38" width="38" height="11" strokeWidth=".7" /><circle cx="44" cy="43.5" r="2" strokeWidth=".7" /><path d="M52 43.5 H70" strokeWidth=".7" /><rect x="38" y="58" width="38" height="32" strokeWidth=".9" /><path d="M71 70 V78" strokeWidth="1.6" /><rect x="94" y="38" width="44" height="64" rx="2" /><path d="M94 48 H138" strokeWidth=".7" /><path d="M100 60 L116 84 L132 60" strokeDasharray="3 2.5" strokeWidth=".8" /><path d="M116 84 V94 H86" strokeWidth=".9" /><line x1="4" y1="102" x2="156" y2="102" strokeWidth=".9" /></g><path d="M8 106 l-4 6 M18 106 l-4 6 M28 106 l-4 6 M38 106 l-4 6 M48 106 l-4 6 M58 106 l-4 6 M68 106 l-4 6 M78 106 l-4 6 M88 106 l-4 6 M98 106 l-4 6 M108 106 l-4 6 M118 106 l-4 6 M128 106 l-4 6 M138 106 l-4 6 M148 106 l-4 6" stroke="#1B2A4A" strokeWidth=".6" /><text x="100" y="32" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#1B2A4A">zasobnik</text></svg>
  );
}

/** Kocioł zgazowujący drewno */
function Rys_drewno({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className}  viewBox="0 0 160 120" width="100%"><g fill="none" stroke="#1B2A4A" strokeWidth="1.2" strokeLinejoin="round"><rect x="72" y="4" width="14" height="18" /><rect x="46" y="22" width="68" height="80" rx="2" /><path d="M46 34 H114" strokeWidth=".7" /><circle cx="58" cy="28" r="3" strokeWidth=".7" /><path d="M66 28 H92" strokeWidth=".7" /><circle cx="104" cy="28" r="3" strokeWidth=".7" /><rect x="56" y="42" width="48" height="28" strokeWidth=".9" /><path d="M60 46 H100 M60 52 H100" strokeWidth=".5" strokeDasharray="2 2" /><rect x="56" y="76" width="48" height="18" strokeWidth=".9" /><path d="M98 52 V60 M98 82 V88" strokeWidth="1.6" /><line x1="4" y1="102" x2="156" y2="102" strokeWidth=".9" /></g><path d="M8 106 l-4 6 M18 106 l-4 6 M28 106 l-4 6 M38 106 l-4 6 M48 106 l-4 6 M58 106 l-4 6 M68 106 l-4 6 M78 106 l-4 6 M88 106 l-4 6 M98 106 l-4 6 M108 106 l-4 6 M118 106 l-4 6 M128 106 l-4 6 M138 106 l-4 6 M148 106 l-4 6" stroke="#1B2A4A" strokeWidth=".6" /><text x="118" y="58" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#1B2A4A">komora</text></svg>
  );
}

/** Kocioł gazowy kondensacyjny */
function Rys_gaz({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className}  viewBox="0 0 160 120" width="100%"><defs><pattern id="hh3" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#1B2A4A" strokeWidth=".6" /></pattern></defs><rect x="14" y="2" width="10" height="116" fill="url(#hh3)" opacity=".6" /><g fill="none" stroke="#1B2A4A" strokeWidth="1.2" strokeLinejoin="round"><line x1="24" y1="2" x2="24" y2="118" /><rect x="70" y="4" width="18" height="12" /><path d="M74 4 V16 M84 4 V16" strokeWidth=".6" /><rect x="48" y="16" width="62" height="78" rx="3" /><path d="M24 30 H48" strokeWidth=".7" /><rect x="64" y="70" width="30" height="11" strokeWidth=".8" /><path d="M68 75.5 H82" strokeWidth=".6" /><circle cx="89" cy="75.5" r="1.6" strokeWidth=".6" /><path d="M58 94 V112 M70 94 V112 M82 94 V112 M94 94 V112 M102 94 V104 a4 4 0 0 0 8 0 V100" /><path d="M54 112 H62 M66 112 H74 M78 112 H86 M90 112 H98" strokeWidth=".9" /></g><text x="114" y="108" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#1B2A4A">syfon</text></svg>
  );
}

const rysunki: Record<KluczRysunku, (p: { className?: string }) => React.ReactElement> = {
  pompa: Rys_pompa,
  gruntowa: Rys_gruntowa,
  pellet: Rys_pellet,
  drewno: Rys_drewno,
  gaz: Rys_gaz,
};

/** Mały rysunek technologii (karty kategorii). Dekoracyjny – aria-hidden. */
export function RysunekTechnologii({ klucz, className }: { klucz: KluczRysunku; className?: string }) {
  const R = rysunki[klucz];
  return <R className={className} />;
}
