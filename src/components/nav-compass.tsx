"use client";

import { useEffect, useState } from "react";
import { at } from "@/lib/base-path";

interface Nav {
  position?: { lat: number; lon: number; ts: number } | null;
  place?: { locality: string | null; area: string | null; country: string | null; road: string | null } | null;
  dish?: { heading?: number } | null;
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const AMBER = "#ffa31a", WHITE = "#ffd18c", DIM = "#9e6e33";
type Shape = { k: "road" | "major" | "water" | "building" | "rail"; c: [number, number][] };
const SPAN = 220;   // metres from the centre to the card's edge (square layout)

// Where the ship is and which way its nose points: a hand-drawn amber map (OpenStreetMap roads, rail, water,
// buildings — no names, fetched through the bot) around the truck (no labels, tinted amber),
// a compass ring over it, the truck as a dot with a line out to its heading (Starlink dish attitude, see
// the bot), then the place. Square on phones, wide on large screens.
export function NavCompass() {
  const [d, setD] = useState<Nav | null>(null);
  useEffect(() => {
    const load = () => fetch(at("/api/remote-state"), { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const cell = d?.position ? `${d.position.lat.toFixed(3)},${d.position.lon.toFixed(3)}` : null;
  useEffect(() => {
    if (!cell) return;
    const [la, lo] = cell.split(",");
    fetch(at(`/api/map?lat=${la}&lon=${lo}`)).then((r) => r.json()).then((j) => setShapes(j.shapes ?? [])).catch(() => {});
  }, [cell]);
  const p = d?.position;
  if (!p) return null;
  const h = typeof d?.dish?.heading === "number" ? d.dish.heading : null;
  const place = d?.place;
  const name = [place?.locality, place?.country].filter(Boolean).join(", ") || "Unknown location";
  const map = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=15/${p.lat}/${p.lon}`;

  // local metres around the truck (equirectangular is fine at this scale); y grows southwards like the screen
  const kx = 111320 * Math.cos(p.lat * Math.PI / 180), ky = 110540;
  const path = (c: [number, number][]) => c.map(([lo, la], i) => `${i ? "L" : "M"}${((lo - p.lon) * kx).toFixed(1)} ${(-(la - p.lat) * ky).toFixed(1)}`).join("");
  const style: Record<Shape["k"], React.SVGProps<SVGPathElement>> = {
    building: { fill: AMBER, fillOpacity: 0.1, stroke: AMBER, strokeOpacity: 0.22, strokeWidth: 1 },
    water: { fill: AMBER, fillOpacity: 0.06, stroke: AMBER, strokeOpacity: 0.3, strokeWidth: 2 },
    rail: { fill: "none", stroke: DIM, strokeOpacity: 0.5, strokeWidth: 2 },
    road: { fill: "none", stroke: AMBER, strokeOpacity: 0.38, strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" },
    major: { fill: "none", stroke: AMBER, strokeOpacity: 0.7, strokeWidth: 9, strokeLinecap: "round", strokeLinejoin: "round" },
  };
  const order: Shape["k"][] = ["water", "building", "rail", "road", "major"];

  const C = 150, R = 142;
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  return (
    // full bleed: edge to edge on phones (cancels the page's side padding); on large screens from the window edge to the hairline
    <section className="relative -mx-5 w-[calc(100%+2.5rem)] lg:-ml-10 lg:-mr-12 lg:w-[calc(100%+5.5rem)] aspect-square lg:aspect-[2/1] overflow-hidden" style={{ background: "#070402" }}>
      {/* the map: OpenStreetMap geometry drawn in amber, no labels */}
      <svg viewBox={`${-SPAN} ${-SPAN} ${2 * SPAN} ${2 * SPAN}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full" aria-hidden>
        {order.map((k) => shapes.filter((x) => x.k === k).map((x, i) => (
          <path key={`${k}${i}`} d={path(x.c) + (k === "building" || (k === "water" && x.c.length > 3 && x.c[0][0] === x.c[x.c.length - 1][0]) ? "Z" : "")}
            {...style[k]} fill={k === "water" && x.c[0][0] !== x.c[x.c.length - 1][0] ? "none" : style[k].fill} />
        )))}
      </svg>
      {/* vignette so the edges fall into the panel's black */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(circle at 50% 50%, transparent 35%, #070402 92%)" }} />

      {/* compass ring and the truck, centred on its position */}
      <svg viewBox="0 0 300 300" className="absolute left-1/2 top-1/2 h-[94%] -translate-x-1/2 -translate-y-1/2" role="img"
        aria-label={h != null ? `Nose heading ${h} degrees` : "Compass"}>
        <defs>
          <filter id="nav-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* a light, wide compass: one faint ring, a tick every 30°, N/E/S/W — the map stays the star */}
        <circle cx={C} cy={C} r={R} fill="none" stroke={AMBER} strokeOpacity={0.22} strokeWidth={0.8} />
        {ticks.filter((a) => a % 30 === 0).map((a) => {
          const rad = (a - 90) * Math.PI / 180, r1 = R - (a % 90 === 0 ? 7 : 4);
          return <line key={a} x1={C + R * Math.cos(rad)} y1={C + R * Math.sin(rad)} x2={C + r1 * Math.cos(rad)} y2={C + r1 * Math.sin(rad)}
            stroke={AMBER} strokeOpacity={a % 90 === 0 ? 0.45 : 0.25} strokeWidth={0.8} />;
        })}
        {(["N", "E", "S", "W"] as const).map((l, i) => {
          const rad = (i * 90 - 90) * Math.PI / 180, r = R - 15;
          return <text key={l} x={C + r * Math.cos(rad)} y={C + r * Math.sin(rad) + 3.5} textAnchor="middle" fontSize={9}
            fill={l === "N" ? AMBER : WHITE} fillOpacity={l === "N" ? 0.7 : 0.35} style={{ fontFamily: "var(--font-tech)" }}>{l}</text>;
        })}
        {/* the truck: a dot, and a line from it out to the ring at the nose's heading */}
        {h != null && (
          <g transform={`rotate(${h} ${C} ${C})`} filter="url(#nav-glow)">
            <line x1={C} y1={C} x2={C} y2={C - R} stroke={AMBER} strokeOpacity={0.85} strokeWidth={1} />
            <circle cx={C} cy={C - R} r={2.2} fill={AMBER} />
          </g>
        )}
        <circle cx={C} cy={C} r={4.5} fill={AMBER} filter="url(#nav-glow)" />
        <circle cx={C} cy={C} r={9} fill="none" stroke={AMBER} strokeOpacity={0.35} strokeWidth={0.8} />
      </svg>

      <div className="absolute left-5 right-5 top-3 flex items-baseline justify-between text-[10px] uppercase tracking-[0.2em]" style={{ color: DIM }}>
        <span>Nav</span>
        <span>{h != null ? `heading ${h}° ${COMPASS[Math.round(h / 45) % 8]}` : "heading —"}</span>
      </div>
      <div className="absolute left-5 right-5 bottom-3 text-right space-y-0.5">
        <a href={map} target="_blank" rel="noreferrer" className="ms-big block text-2xl truncate hover:text-white transition-colors">{name}</a>
      </div>
      <span className="absolute left-2 bottom-1 text-[7px]" style={{ color: "#3a2a14" }}>© OpenStreetMap</span>
    </section>
  );
}
