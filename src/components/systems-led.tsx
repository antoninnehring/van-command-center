"use client";

import { useEffect, useState } from "react";
import { at } from "@/lib/base-path";

interface Bot {
  error?: string;
  shellyOnline?: boolean;
  thermostat?: { reason?: string; ts?: number } | null;
}

// « All systems go »: a small outlined lamp that glows only when everything answers and nothing is wrong —
// the bot and the heating Shelly are online, the thermostat reported in the last 5 min without a fault,
// and the battery reading is fresh and above 20 %. Otherwise the lamp is off.
export function SystemsLed({ batteryOk, remote }: { batteryOk: boolean; remote: boolean }) {
  const [b, setB] = useState<Bot | null>(null);
  useEffect(() => {
    const load = () => fetch(at("/api/remote-state"), { cache: "no-store" }).then((r) => r.json()).then(setB).catch(() => setB({ error: "x" }));
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);
  const th = b?.thermostat;
  const fresh = !!th?.ts && Date.now() / 1000 - th.ts < 300;
  const ok = !!b && !b.error && !!b.shellyOnline && fresh && !["sonde", "batterie", "demarrage"].includes(th?.reason ?? "") && batteryOk;
  const night = !!b && !b.error && fresh && th?.reason === "nuit";
  const offline = !b || !!b.error || !b.shellyOnline || !fresh;
  // three status lamps side by side, each always there: lit (outline + lamp + glow) or dark
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Lamp on={ok} color="#ffa31a" label="all systems go" title="Bot, Shelly, thermostat and battery all answer" />
      <Lamp on={night} color="#ffa31a" label="night mode" title="The thermostat is on its night set point" />
      <Lamp on={remote} color="#ffa31a" label="remote" title="Readings come over Starlink: the Mac isn't in Bluetooth range" />
      <Lamp on={offline} color="#ff3b3b" label="offline" title="The truck (Shelly over Starlink) doesn't answer" />
    </div>
  );
}

function Lamp({ on, color, label, title }: { on: boolean; color: string; label: string; title: string }) {
  const OFF = "#4a3a24";
  return (
    <span title={title} className="inline-flex items-center gap-1.5 rounded-[2px] px-1.5 py-[2px] text-[9px] uppercase tracking-[0.2em] leading-none"
      style={{ color: on ? color : OFF, boxShadow: on ? `inset 0 0 0 1px ${color}, 0 0 10px ${color}44` : `inset 0 0 0 1px ${OFF}` }}>
      <span className="inline-block h-1.5 w-1.5 rounded-full"
        style={{ border: `1px solid ${on ? color : OFF}`, background: on ? color : "transparent", boxShadow: on ? `0 0 5px ${color}` : "none" }} />
      <span style={{ textShadow: on ? `0 0 6px ${color}99` : "none" }}>{label}</span>
    </span>
  );
}
