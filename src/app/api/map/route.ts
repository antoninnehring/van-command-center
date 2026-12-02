import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Bare map geometry (roads, rail, water, buildings — no names) around the truck, for the Nav card.
// The bot fetches it from OpenStreetMap on a server (Overpass refuses the truck's Starlink address) and caches it.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const state = process.env.REMOTE_STATE_URL;
  if (!state) return NextResponse.json({ shapes: [] });
  try {
    const r = await fetch(`${state.replace(/\/state$/, "/map")}?lat=${u.searchParams.get("lat")}&lon=${u.searchParams.get("lon")}`,
      { cache: "no-store", signal: AbortSignal.timeout(90_000) });
    return NextResponse.json(await r.json(), { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch {
    return NextResponse.json({ shapes: [] });
  }
}
