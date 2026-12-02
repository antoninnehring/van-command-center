// Wordmark: slanted tracked wordmark, three speed lines trailing to the left,
// rendered like an old LCD/VFD readout — fine horizontal scanlines cut through the glyphs, amber glow,
// and a faint unlit "ghost" of the whole mark behind it. Text only, no icon.
export function BrandLogo({ className = "" }: { className?: string }) {
  const mark = (fillA: string, fillB: string, trail: string) => (
    <g transform="skewX(-16)">
      <rect x="-412" y="-24" width="110" height="3" rx="1.5" fill={trail} />
      <rect x="-382" y="-15" width="80" height="3" rx="1.5" fill={trail} />
      <rect x="-352" y="-6" width="50" height="3" rx="1.5" fill={trail} />
      <text x="0" y="0" textAnchor="end" fontSize="32" letterSpacing="5" style={{ fontFamily: "var(--font-tech), sans-serif" }}>
        <tspan fontWeight="500" fill={fillA}>VICTRON</tspan>
        <tspan dx="14" fontWeight="400" fill={fillB}>LIVE</tspan>
      </text>
    </g>
  );
  return (
    <svg viewBox="-424 -40 428 50" preserveAspectRatio="xMinYMid meet" className={className} role="img" aria-label="Victron Live">
      <defs>
        <linearGradient id="brand-trail" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffa31a" stopOpacity="0" />
          <stop offset="1" stopColor="#ffa31a" stopOpacity="0.95" />
        </linearGradient>
        {/* LCD scanlines: lit 1.6 units, dark 0.9 units */}
        <pattern id="brand-scan" width="4" height="2.5" patternUnits="userSpaceOnUse">
          <rect width="4" height="1.6" fill="#fff" />
        </pattern>
        <mask id="brand-lcd">
          <rect x="-430" y="-45" width="440" height="60" fill="url(#brand-scan)" />
        </mask>
        <filter id="brand-glow" x="-10%" y="-60%" width="120%" height="220%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* unlit ghost segments */}
      <g opacity="0.08">{mark("#ffa31a", "#ffa31a", "#ffa31a")}</g>
      {/* lit readout through the scanline mask */}
      <g mask="url(#brand-lcd)" filter="url(#brand-glow)">{mark("#ffd18c", "#ffa31a", "url(#brand-trail)")}</g>
    </svg>
  );
}
