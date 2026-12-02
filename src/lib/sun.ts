// Sunrise / sunset for a position, no dependency: the classic NOAA / SunCalc formulas
// (mean anomaly, equation of centre, solar transit, hour angle at -0.833° for the refracted disc).
const DAY_MS = 86_400_000;
const J1970 = 2440588, J2000 = 2451545, J0 = 0.0009;
const RAD = Math.PI / 180;
const OBLIQUITY = RAD * 23.4397;

const toJulian = (ms: number) => ms / DAY_MS - 0.5 + J1970;
const fromJulian = (j: number) => (j + 0.5 - J1970) * DAY_MS;

export interface SunEvent { kind: "sunrise" | "sunset"; ts: number }   // ts in ms

function eventsAround(ms: number, lat: number, lon: number): SunEvent[] {
  const lw = RAD * -lon, phi = RAD * lat;
  const d = toJulian(ms) - J2000;
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const approx = (ht: number) => J0 + (ht + lw) / (2 * Math.PI) + n;
  const ds0 = approx(0);
  const M = RAD * (357.5291 + 0.98560028 * ds0);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(OBLIQUITY) * Math.sin(L));
  const transit = (ds: number) => J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const cosW = (Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (!Number.isFinite(cosW) || cosW < -1 || cosW > 1) return [];   // polar day / night
  const w = Math.acos(cosW);
  const noon = transit(ds0);
  const set = transit(approx(w));
  return [
    { kind: "sunrise", ts: fromJulian(noon - (set - noon)) },
    { kind: "sunset", ts: fromJulian(set) },
  ];
}

// Every sunrise and sunset between two instants (ms), oldest first.
export function sunEvents(fromMs: number, toMs: number, lat: number, lon: number): SunEvent[] {
  if (![fromMs, toMs, lat, lon].every(Number.isFinite) || toMs < fromMs) return [];
  const out: SunEvent[] = [];
  for (let t = fromMs - DAY_MS; t <= toMs + DAY_MS; t += DAY_MS) {
    for (const e of eventsAround(t, lat, lon)) {
      if (e.ts >= fromMs && e.ts <= toMs && !out.some((o) => o.kind === e.kind && Math.abs(o.ts - e.ts) < 60_000)) out.push(e);
    }
  }
  return out.sort((a, b) => a.ts - b.ts);
}
