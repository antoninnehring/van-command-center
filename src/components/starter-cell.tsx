"use client";

import { useEffect, useState } from "react";
import { at } from "@/lib/base-path";

// Starter (engine) batteries, 20/11: two 12 V lead batteries in series, read by the Orion XS « Main Reactor » at its
// input and kept by the bot. The bot alerts at 24,5 V then 24,2 V (engine off, for 20 min). Hidden while the engine runs.
interface Starter { v?: number; load?: { since?: number; drop?: number } | null; mode?: string; pct?: number | null; ts?: number; warn?: number; urgent?: number; coldMin?: number | null }

// thresholds rise with the cold forecast (bot, 20/11)
const word = (v: number, warn: number, urgent: number) => (v >= warn + 0.3 ? "starts fine" : v >= warn ? "watch it" : v >= urgent ? "start soon" : "may not start");

export function StarterCell() {
  const [s, setS] = useState<Starter | null>(null);
  useEffect(() => {
    const load = () => fetch(at("/api/remote-state"), { cache: "no-store" }).then((r) => r.json()).then((d) => setS(d?.starter ?? null)).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);
  if (!s || s.v == null || s.mode === "moteur" || Date.now() / 1000 - (s.ts ?? 0) > 600) return null;
  const cut = s.mode === "coupé", emergency = s.mode === "secours";
  const warn = s.warn ?? 24.5, urgent = s.urgent ?? 24.2;
  // the cab Webasto pulls on these batteries: the bot spots it and gives the drop (23/11); show the resting voltage
  const drop = s.mode === "repos" ? s.load?.drop ?? 0 : 0;
  const vr = s.v + drop;
  const low = s.mode === "repos" && vr < warn;
  const cold = s.coldMin != null && s.coldMin < 5 ? ` · ${Math.round(s.coldMin)}° ahead` : "";
  const detail = cut ? "not read · selector on 2 / OFF" : emergency ? "emergency charge running" : `≈ ${s.pct ?? "?"} % · engine off · ${word(vr, warn, urgent)}${cold}${drop > 0 ? ` · cab heater on, reads ${s.v.toFixed(1)} V` : ""}`;
  return (
    <div className={`ms-cell ${low ? "ms-cell-alert" : ""}`}>
      <div className="ms-label">Starter</div>
      <div className="ms-big text-4xl mt-2">{cut ? "–" : `${vr.toFixed(1)} V`}</div>
      <p className="ms-sub mt-2 text-sm">{detail}</p>
    </div>
  );
}
