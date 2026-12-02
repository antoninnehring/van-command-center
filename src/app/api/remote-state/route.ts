import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

let placeCache: { key: string; place: Record<string, string | null> | null } = { key: "", place: null };

// Temperatures, thermostat and heater history from the optional state bot, which talks to the
// heating controller. The URL carries a secret, so it lives in .env.local, never in the client.
export async function GET() {
  const url = process.env.REMOTE_STATE_URL;
  if (!url) return NextResponse.json({ error: "REMOTE_STATE_URL is not set" }, { status: 200 });
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return NextResponse.json({ error: `bot answered ${res.status}` }, { status: 200 });
    const data = await res.json();
    // place name for the truck's position (OpenStreetMap), cached per rounded position
    const pos = data?.position;
    if (pos && typeof pos.lat === "number") {
      const key = `${pos.lat.toFixed(2)},${pos.lon.toFixed(2)}`;
      if (placeCache.key !== key) {
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&accept-language=en&lat=${pos.lat}&lon=${pos.lon}`,
            { headers: { "User-Agent": "victron-dashboard/1.0" }, signal: AbortSignal.timeout(5000) });
          const a = ((await r.json()) as { address?: Record<string, string> }).address ?? {};
          placeCache = { key, place: {
            locality: a.village || a.town || a.city || a.hamlet || a.suburb || a.municipality || null,
            area: a.county || a.state || null, country: a.country || null, road: a.road || null,
          } };
        } catch { /* keep the old one */ }
      }
      data.place = placeCache.place;
    }
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "unreachable" }, { status: 200 });
  }
}
