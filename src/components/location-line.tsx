"use client";

import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { IconPin } from "@/components/ms-icons";
import { at } from "@/lib/base-path";

interface Loc {
  position?: { lat: number; lon: number; ts: number } | null;
  place?: { locality: string | null; area: string | null; country: string | null; road: string | null } | null;
  dish?: { heading?: number; ts?: number } | null;
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compass = (deg: number) => COMPASS[Math.round(deg / 45) % 8];

// Where the truck is: place name, region, coordinates, age of the fix, link to the map.
export function LocationLine() {
  const [d, setD] = useState<Loc | null>(null);
  useEffect(() => {
    const load = () => fetch(at("/api/remote-state"), { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => {});
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  const p = d?.position;
  if (!p) return null;
  const place = d?.place;
  const name = [place?.locality, place?.country].filter(Boolean).join(", ") || "Unknown location";
  const map = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=13/${p.lat}/${p.lon}`;
  return (
    <section>
      <div className="ms-row">
        <div className="ms-label flex items-center gap-2"><IconPin color="#dc9e4d" />Location</div>
        <a href={map} target="_blank" rel="noreferrer" className="ms-big text-2xl sm:text-3xl text-right hover:text-white transition-colors">{name}</a>
      </div>
      <p className="ms-sub mt-2 text-right">
        {place?.road ?? ""}
        {place?.road ? " · " : ""}
        {p.lat.toFixed(3)}° N, {p.lon.toFixed(3)}° E · {formatDistanceToNow(p.ts * 1000, { addSuffix: true })}
      </p>
      {typeof d?.dish?.heading === "number" && (
        // the nose's heading, from the Starlink dish's attitude (calibrated once, see the bot)
        <p className="ms-sub mt-1 flex items-center justify-end gap-2">
          <svg viewBox="0 0 24 24" width={14} height={14} style={{ transform: `rotate(${d.dish.heading}deg)` }} aria-hidden>
            <path d="M12 3l5 17-5-4-5 4z" fill="none" stroke="#dc9e4d" strokeWidth={1.5} strokeLinejoin="round" />
          </svg>
          nose {d.dish.heading}° {compass(d.dish.heading)}
        </p>
      )}
    </section>
  );
}
