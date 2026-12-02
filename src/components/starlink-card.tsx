"use client";

import { useEffect, useState } from "react";
import { at } from "@/lib/base-path";

// Starlink figures for the Bridge tab (18/11): read by the bot from the dish through the Shelly every 2 min,
// plus the Mac's last speed test after a stop. "down/up now" is what is flowing at that moment, not the capacity.
interface Dish {
  ping_ms?: number; down_bps?: number; up_bps?: number; obstructed?: number; drop?: number;
  uptime_s?: number | null; power_save?: { start_min?: number; dur_min?: number } | null; ts?: number;
}
interface Speed { dl?: number; ul?: number; ts?: number }

const AMBER = "#ffa31a", HEAT = "#ff3b3b";
const rate = (b?: number) => (b == null ? "–" : b >= 1e6 ? `${(b / 1e6).toFixed(1)} Mb` : `${Math.round(b / 1e3)} kb`);
const hm = (m: number) => { const x = Math.round(m) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
const ago = (ts: number) => { const s = Math.max(0, Date.now() / 1000 - ts); return s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };

export function StarlinkCard() {
  const [d, setD] = useState<{ dish?: Dish | null; speedtest?: Speed | null } | null>(null);
  useEffect(() => {
    const load = () => fetch(at("/api/remote-state"), { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);
  const dish = d?.dish;
  if (!dish || (dish.ping_ms == null && dish.down_bps == null)) return null;
  const stale = Date.now() / 1000 - (dish.ts ?? 0) > 6 * 60;
  const up = dish.uptime_s != null ? `up ${Math.floor(dish.uptime_s / 86400)}d ${Math.floor((dish.uptime_s % 86400) / 3600)}h` : "online";
  const blocked = dish.obstructed ?? 0;
  const st = d?.speedtest;
  const extra = [
    st?.dl != null && st?.ul != null ? `speed test ${Math.round(st.dl)} ↓ / ${Math.round(st.ul)} ↑ Mbit/s${st.ts ? ` · ${ago(st.ts)}` : ""}` : null,
    (dish.drop ?? 0) > 0.005 ? `${Math.round((dish.drop ?? 0) * 100)} % packets lost` : null,
    dish.power_save?.start_min != null && dish.power_save?.dur_min != null ? `sleeps ${hm(dish.power_save.start_min)}–${hm(dish.power_save.start_min + dish.power_save.dur_min)}` : null,
  ].filter(Boolean).join(" · ");
  const cells: [string, string, boolean?][] = [
    [dish.ping_ms != null ? `${Math.round(dish.ping_ms)} ms` : "–", "latency"],
    [rate(dish.down_bps), "down now"],
    [rate(dish.up_bps), "up now"],
    [`${(blocked * 100).toFixed(1)} %`, "sky blocked", blocked > 0.1],
  ];
  return (
    <section className={`ms-cell ms-neon${stale ? " opacity-50" : ""}`}>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <span className="ms-label">Starlink</span>
        <span className="ms-sub text-sm" style={{ color: stale ? HEAT : AMBER }}>{stale ? "silent" : up}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {cells.map(([v, l, warn]) => (
          <div key={l}>
            <div className="ms-big text-2xl" style={warn ? { color: HEAT } : undefined}>{v}</div>
            <div className="text-xs text-[color:var(--ms-dim)]">{l}</div>
          </div>
        ))}
      </div>
      {extra && <div className="ms-sub text-sm mt-2">{extra}</div>}
    </section>
  );
}
