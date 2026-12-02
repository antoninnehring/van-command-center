import { readFileSync } from "fs";
import { join } from "path";

// Today's consumption, hour by hour: what the truck drew at that hour on the previous days (load = solar + DC-DC
// − battery power), and the day's balance against the solar forecast. Same rules as the Mac widget's Projection.swift.

interface Point { t: string; solar?: number; current?: number; dcdcW?: number }

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

const load = (p: Point, volts: number) => Math.max(0, (p.solar ?? 0) + (p.dcdcW ?? 0) - volts * (p.current ?? 0));

/** watts for each hour of the day, averaged over up to the last 7 days (null without history) */
export function projectedLoad(todayIso: string, volts: number): number[] | null {
  let days: Record<string, { timeseries?: Point[] }>;
  try {
    days = JSON.parse(readFileSync(join(process.cwd(), "ble-history.json"), "utf-8")).days ?? {};
  } catch {
    return null;
  }
  const sum = Array(24).fill(0), n = Array(24).fill(0);
  for (const key of Object.keys(days).filter((k) => k < todayIso).sort().slice(-7)) {
    const hs = Array(24).fill(0), hn = Array(24).fill(0);
    for (const p of days[key].timeseries ?? []) {
      const m = minutes(p.t);
      if (m == null || p.current == null) continue;
      hs[Math.floor(m / 60)] += load(p, volts); hn[Math.floor(m / 60)] += 1;
    }
    for (let h = 0; h < 24; h++) if (hn[h] > 0) { sum[h] += hs[h] / hn[h]; n[h] += 1; }
  }
  const known = sum.map((s, h) => (n[h] > 0 ? s / n[h] : null)).filter((v): v is number => v != null);
  if (!known.length) return null;
  const fallback = known.reduce((a, b) => a + b, 0) / known.length;
  return sum.map((s, h) => (n[h] > 0 ? s / n[h] : fallback));
}

export { externalInput } from "./consumption-math";

/** kWh the battery ends today with against this morning: what it actually took or gave so far (every source: sun,
 *  shore, DC-DC), then the forecast sun minus the usual draw for the rest of the day */
export function dayBalance(points: Point[], solar: number[], loadW: number[], volts: number, now = new Date()) {
  let net = 0;
  let last: { m: number; w: number } | null = null;
  for (const p of points) {
    const m = minutes(p.t);
    if (m == null) continue;
    if (last && m < last.m) { net = 0; last = null; }
    const w = volts * (p.current ?? 0);
    if (last && m - last.m <= 30) net += ((last.w + w) / 2) * ((m - last.m) / 60);
    last = { m, w };
  }
  const nowM = now.getHours() * 60 + now.getMinutes();
  let rest = 0;
  for (let h = 0; h < 24; h++) rest += ((solar[h] ?? 0) - loadW[h]) * (Math.max(0, Math.min(60, h * 60 + 60 - nowM)) / 60);
  return (net + rest) / 1000;
}
