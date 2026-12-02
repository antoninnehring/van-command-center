// A handful of hand-drawn retro-futuristic icons (no icon library): thin neon strokes on a 24-grid,
// chamfered corners like old sci-fi consoles, a soft glow from the current color.
type P = { color: string; size?: number; className?: string };

function Frame({ color, size = 26, className = "", children }: P & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="none" stroke={color}
      strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${color})` }} aria-hidden>
      {children}
    </svg>
  );
}

// heater as a jet engine seen from the side: intake ring, tapered body, nozzle, exhaust streaks
export const IconHeater = (p: P) => (
  <Frame {...p}>
    <ellipse cx="5" cy="12" rx="2" ry="6" />
    <path d="M5 6l9 2v8l-9 2" />
    <path d="M14 8.5l3 1.5v4l-3 1.5" />
    <path d="M5 9.5v5M9 7.5v9" />
    <path d="M18.5 10.5h3M19 12h4M18.5 13.5h3" />
  </Frame>
);

// shore power: a plug with two pins and its cable
export const IconPlug = (p: P) => (
  <Frame {...p}>
    <path d="M9 3v4M15 3v4" />
    <path d="M6.5 7h11v3.5a5.5 5.5 0 0 1-11 0z" />
    <path d="M12 16v5" />
  </Frame>
);

// power: the classic broken ring with its bar (used for « absent », heating disabled)
export const IconPower = (p: P) => (
  <Frame {...p}>
    <path d="M7.2 6.4a7.5 7.5 0 1 0 9.6 0" />
    <path d="M12 3v8" />
  </Frame>
);

// fan: three swept blades around a hub, inside a chamfered housing
export const IconFan = (p: P) => (
  <Frame {...p}>
    <path d="M7 3h10l4 4v10l-4 4H7l-4-4V7z" />
    <circle cx="12" cy="12" r="1.4" />
    <path d="M12 10.6c0-3 1.5-4.6 3.6-4.2M13.2 12.7c2.6 1.5 3.2 3.6 1.8 5.2M10.8 12.7c-2.6 1.5-4.8 1-5.2-1" />
  </Frame>
);

// battery cell: chamfered can with a terminal and three level bars
export const IconBattery = (p: P) => (
  <Frame {...p}>
    <path d="M4 7h14l2 2v6l-2 2H4z" />
    <path d="M21.5 10.5v3" />
    <path d="M7 10v4M10 10v4M13 10v4" />
  </Frame>
);

// sun: a ring with eight short rays, two of them longer (orbit marks)
export const IconSun = (p: P) => (
  <Frame {...p}>
    <circle cx="12" cy="12" r="3.6" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2 2M16.7 16.7l2 2M18.7 5.3l-2 2M7.3 16.7l-2 2" />
  </Frame>
);

// thermometer: slim column with a ringed bulb and scale ticks
export const IconTemp = (p: P) => (
  <Frame {...p}>
    <path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" />
    <path d="M12 9v7.5M16.5 6h2M16.5 9h1.5M16.5 12h2" />
  </Frame>
);

// position: a chamfered pin with a crosshair dot
export const IconPin = (p: P) => (
  <Frame {...p}>
    <path d="M12 21s-6-5.4-6-11a6 6 0 0 1 12 0c0 5.6-6 11-6 11z" />
    <circle cx="12" cy="10" r="2" />
    <path d="M12 6.5v1M12 12.5v1M8.5 10h1M14.5 10h1" />
  </Frame>
);

// inside: the ship — a chamfered hull seen from the side, cockpit window, two engine flames
export const IconInside = (p: P) => (
  <Frame {...p}>
    <path d="M3 13l3-4h9l6 4-6 3H6z" />
    <path d="M14 10.5l2.5 2.5" />
    <path d="M7 16l-2 3M11 16l-1 3" />
  </Frame>
);

// outside: a ridge line under a crescent moon, open sky
export const IconOutside = (p: P) => (
  <Frame {...p}>
    <path d="M2.5 19.5l5.5-8 4 5 3-3.5 6.5 6.5z" />
    <path d="M17.5 3.5a3.5 3.5 0 1 0 3 5.2 3 3 0 0 1-3-5.2z" />
  </Frame>
);
